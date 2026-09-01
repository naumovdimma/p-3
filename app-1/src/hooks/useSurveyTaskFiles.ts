import { useEffect, useState } from 'react';
import { tasksApi } from '@/services/api-extended';
import { ProjectFile, useProjectFiles } from '@/hooks/useProjectFiles';

const SURVEY_TASK_TITLE = 'Обследование объекта';

/** Files attached to the backend task assigned to the survey engineer. */
export function useSurveyTaskFiles(projectId: string, engineerId?: string) {
  const { files: projectFiles, refresh } = useProjectFiles(projectId);
  const [taskId, setTaskId] = useState<string>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    tasksApi.getAll({ project_id: projectId }).then((tasks) => {
      const surveyTask = tasks.find((task) =>
        task.title === SURVEY_TASK_TITLE
        && (!engineerId || String(task.assignee_employee_id) === String(engineerId))
      );
      if (active) {
        setTaskId(surveyTask?.id != null ? String(surveyTask.id) : undefined);
        setLoading(false);
      }
    }).catch(() => {
      if (active) {
        setTaskId(undefined);
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [projectId, engineerId]);

  const files: ProjectFile[] = taskId
    ? projectFiles.filter((file) => String(file.task_id) === taskId)
    : [];

  return { files, taskId, loading, refresh };
}
