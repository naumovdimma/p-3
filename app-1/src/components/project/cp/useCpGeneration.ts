import { useState } from 'react';
import { toast } from 'sonner';
import type { CPEntityPricing, CPTextBlock, CPVersion, Project, SalesStage } from '@/types/project';
import type { DocumentTemplateMetadata } from '@/services/document-templates';
import { filesApi } from '@/services/api';
import { downloadBlob } from '@/services/docx-generators';
import type { LegalEntity } from '@/services/legal-entities';
import { toPdfCompany } from '@/services/legal-entities';
import { generateCPXlsx } from '@/services/cp-xlsx-generator';
import { generateProjectCpByTemplate } from '@/services/cp-template-renderer';
import { isLineValid, versionItemsFromLines, type CpLine, type CpLineView } from '@/lib/cp-constructor';
import type { CpCustomerObject } from '@/lib/cp-recipient';
import { saveCpFile } from './cp-file-save';

interface Params {
  project: Project;
  sales: SalesStage;
  textBlocks: CPTextBlock[];
  lines: CpLine[];
  oneTimeItems: CpLineView[];
  monthlyItems: CpLineView[];
  finalOneTime: number;
  finalMonthly: number;
  selectedEntityIds: string[];
  selectedEntities: LegalEntity[];
  baseEntityPricing: Record<string, CPEntityPricing>;
  getEntityPricing: (entity: LegalEntity) => CPEntityPricing;
  getEntityTemplate: (entity: LegalEntity) => DocumentTemplateMetadata;
  /** Заказчик из паспорта объекта: организация и контактные лица. */
  customerObject?: CpCustomerObject;
  updateSales: (partial: Partial<SalesStage>) => Promise<void>;
  onOpenChange: (open: boolean) => void;
  onGenerated?: (blob: Blob, fileName: string) => void;
}

/**
 * Generates one PDF and one Excel proposal per selected legal entity, uploads
 * them, and stores a CP version with the effective line values.
 */
export function useCpGeneration({
  project,
  sales,
  textBlocks,
  lines,
  oneTimeItems,
  monthlyItems,
  finalOneTime,
  finalMonthly,
  selectedEntityIds,
  selectedEntities,
  baseEntityPricing,
  getEntityPricing,
  getEntityTemplate,
  customerObject,
  updateSales,
  onOpenChange,
  onGenerated,
}: Params) {
  const [generating, setGenerating] = useState(false);

  const generate = async () => {
    setGenerating(true);
    try {
      if (selectedEntities.length === 0) {
        toast.error('Выберите хотя бы одно юр. лицо');
        return;
      }
      if (lines.some((line) => !isLineValid(line))) {
        toast.error('У всех позиций должно быть название');
        return;
      }
      const dateStr = new Date().toISOString().slice(0, 10);
      const generated: Array<{ blob: Blob; fileName: string; mime: string; entityId: string }> = [];
      const nextPricing: Record<string, CPEntityPricing> = { ...baseEntityPricing };
      for (const entity of selectedEntities) {
        const pricing = getEntityPricing(entity);
        const template = getEntityTemplate(entity);
        const blob = generateProjectCpByTemplate(
          template,
          project,
          oneTimeItems,
          monthlyItems,
          pricing.final_price,
          finalMonthly,
          undefined,
          toPdfCompany(entity),
          sales.cp_section_titles,
          textBlocks,
          customerObject,
        );
        const safeLabel = entity.name.replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_').slice(0, 40);
        const fileName = `КП_${project.request_number}_${safeLabel}_v${pricing.version + 1}_${dateStr}.pdf`;
        const xlsxBlob = await generateCPXlsx(
          project,
          oneTimeItems,
          monthlyItems,
          pricing.final_price,
          finalMonthly,
          undefined,
          toPdfCompany(entity),
          sales.cp_section_titles,
          textBlocks,
          customerObject,
        );
        const xlsxName = fileName.replace(/\.pdf$/i, '.xlsx');
        generated.push({ blob, fileName, mime: 'application/pdf', entityId: entity.id });
        generated.push({
          blob: xlsxBlob,
          fileName: xlsxName,
          mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          entityId: entity.id,
        });
        nextPricing[entity.id] = {
          ...pricing,
          template_id: String(template.id),
          version: pricing.version + 1,
          files: [],
          updated_at: new Date().toISOString(),
        };
      }

      if (generated.length === 0) {
        toast.error('Нет позиций для генерации');
        return;
      }

      const savedFiles: string[] = [];
      const unsavedFiles: string[] = [];
      // Файлы, которые уже были в карточке до генерации: одноимённая запись
      // от прошлой попытки не должна считаться успешным сохранением.
      const knownFileIds = new Set(
        onGenerated
          ? []
          : (await filesApi.getByProject(project.id)).map((row) => String(row?.id)),
      );

      for (const file of generated) {
        if (onGenerated) {
          onGenerated(file.blob, file.fileName);
          savedFiles.push(file.fileName);
        } else {
          try {
            await saveCpFile({
              upload: () => filesApi.upload(
                project.id,
                new File([file.blob], file.fileName, { type: file.mime }),
                'cp',
              ),
              exists: async () => {
                const stored = await filesApi.getByProject(project.id);
                return stored.some(
                  (row) => row?.original_name === file.fileName && !knownFileIds.has(String(row?.id)),
                );
              },
            });
            savedFiles.push(file.fileName);
          } catch (error) {
            console.error('Failed to upload CP to backend', error);
            unsavedFiles.push(file.fileName);
          }
        }
        if (file.mime === 'application/pdf') {
          const url = URL.createObjectURL(file.blob);
          window.open(url, '_blank');
        } else {
          downloadBlob(file.blob, file.fileName);
        }
      }

      if (savedFiles.length === 0) {
        throw new Error(
          unsavedFiles.length
            ? `Не удалось сохранить файлы КП: ${unsavedFiles.join(', ')}. Документы скачаны на компьютер.`
            : 'Не удалось сохранить файлы КП',
        );
      }

      // В версию попадают только файлы, которые реально лежат в карточке.
      for (const file of generated) {
        if (!savedFiles.includes(file.fileName)) continue;
        const pricing = nextPricing[file.entityId];
        if (pricing) pricing.files = [...pricing.files, file.fileName];
      }

      // The versions/cards read project files through useProjectFiles. Notify
      // that hook after the uploads finish so generated links become available
      // immediately, without leaving stale placeholders.
      window.dispatchEvent(new CustomEvent('project-files-changed', {
        detail: { projectId: project.id },
      }));

      const nextVersion: CPVersion = {
        id: `cpv-${Date.now()}`,
        version: (sales.cp_versions?.length ?? 0) + 1,
        created_at: new Date().toISOString(),
        total_one_time: finalOneTime,
        total_monthly: finalMonthly,
        files: savedFiles,
        items: versionItemsFromLines(lines, sales.cp_deadline),
      };
      await updateSales({
        cp_generated: true,
        cp_status: 'generated',
        // Do not carry the removed user-facing КП kind into new snapshots.
        cp_kind: undefined,
        cp_entity_pricing: nextPricing,
        cp_text_blocks: textBlocks,
        cp_legal_entity_ids: selectedEntityIds,
        cp_versions: [...(sales.cp_versions ?? []), nextVersion],
        cp_outcome: sales.cp_outcome && sales.cp_outcome !== 'pending' ? 'pending' : (sales.cp_outcome ?? 'pending'),
      });
      toast.success(
        selectedEntities.length > 1
          ? `Сформировано КП: ${selectedEntities.length}`
          : (sales.cp_generated ? 'КП переформировано' : 'КП сформировано'),
      );
      if (unsavedFiles.length) {
        toast.error(`Не сохранено в карточке: ${unsavedFiles.join(', ')}`);
      }
      onOpenChange(false);
    } catch (error) {
      console.error('CP generation failed', error);
      toast.error(`Ошибка генерации КП: ${error instanceof Error && error.message ? error.message : 'неизвестная ошибка'}`);
    } finally {
      setGenerating(false);
    }
  };

  return { generating, generate };
}
