<?php

use yii\db\Migration;

/**
 * Stores the visual CP renderer in the document directory and connects it to
 * the legal entity that issues the proposal. Existing document types remain
 * untouched; a missing link deliberately remains a valid state for fallback.
 */
class m260914_000001_add_cp_template_links extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%document_template}}', 'template_key', $this->string(80)->notNull()->defaultValue('legacy'));
        $this->update('{{%document_template}}', ['template_key' => 'invoice_pdf'], ['type' => 'invoice']);
        $this->update('{{%document_template}}', ['template_key' => 'contract_pdf'], ['type' => 'contract']);
        $this->update('{{%document_template}}', ['template_key' => 'mounting_act_pdf'], ['type' => 'mounting_act']);

        $this->addColumn('{{%legal_entity}}', 'document_template_id', $this->integer());
        $this->createIndex('idx_legal_entity_document_template', '{{%legal_entity}}', 'document_template_id');
        $this->addForeignKey(
            'fk_legal_entity_document_template',
            '{{%legal_entity}}',
            'document_template_id',
            '{{%document_template}}',
            'id',
            'SET NULL',
            'CASCADE'
        );

        // These are the two existing CP designs. They are intentionally not
        // assigned to a legal entity here: installations may have different
        // directory records, and the UI can link the right record explicitly.
        $this->insert('{{%document_template}}', [
            'name' => 'Коммерческое предложение — Р-3 ГРУП',
            'type' => 'cp',
            'template_key' => 'cp_r3',
            'description' => 'Фирменный бланк Р-3 ГРУП для проектов и ежемесячных услуг.',
            'status' => 'published',
            'sort_order' => 10,
        ]);
        $this->insert('{{%document_template}}', [
            'name' => 'Коммерческое предложение — ПСК СИСТЕМА',
            'type' => 'cp',
            'template_key' => 'cp_psk_systema',
            'description' => 'Фирменный бланк ПСК СИСТЕМА с логотипом, подписью и печатью.',
            'status' => 'published',
            'sort_order' => 11,
        ]);
    }

    public function safeDown()
    {
        $this->dropForeignKey('fk_legal_entity_document_template', '{{%legal_entity}}');
        $this->dropIndex('idx_legal_entity_document_template', '{{%legal_entity}}');
        $this->dropColumn('{{%legal_entity}}', 'document_template_id');
        $this->dropColumn('{{%document_template}}', 'template_key');
    }
}
