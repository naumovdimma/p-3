<?php

namespace backend\services;

use backend\models\Employee;
use backend\models\Notification;
use backend\models\Project;
use backend\models\ProjectAssignee;
use backend\models\ProjectStageData;
use backend\models\Task;
use Yii;
use yii\web\BadRequestHttpException;

final class InstallerAssignmentService
{
    /** Canonical installation work items. Stage alone is deliberately not enough. */
    private const INSTALLATION_TASK_TITLES = ['Провести монтаж', 'Завершить монтажные работы'];

    public static function isInstallationTask(Task $task): bool
    {
        return in_array(trim((string) $task->title), self::INSTALLATION_TASK_TITLES, true)
            && in_array((string) $task->assignee_role, ['Монтажная бригада', 'Инженер'], true);
    }

    public static function request(Project $project): array
    {
        $chief = Employee::find()->where(['primary_role' => 'tech_director'])->orderBy(['id' => SORT_ASC])->one();
        if (!$chief) throw new BadRequestHttpException('Не найден начальник монтажников');

        $tx = Yii::$app->db->beginTransaction();
        try {
            $sales = ProjectStageData::findOne(['project_id' => $project->id, 'stage' => 'sales']);
            $data = $sales && is_array($sales->data) ? $sales->data : [];
            $data['installer_requested'] = true;
            if (!$sales) $sales = new ProjectStageData(['project_id' => $project->id, 'stage' => 'sales']);
            $sales->data = $data;
            if (!$sales->save()) throw new \RuntimeException('Не удалось сохранить запрос монтажника');

            $task = Task::find()->where(['project_id' => $project->id, 'title' => 'Назначение монтажника техдиром'])
                ->andWhere(['status' => ['todo', 'in_progress']])->one();
            if (!$task) {
                $task = new Task([
                    'project_id' => $project->id, 'title' => 'Назначение монтажника техдиром',
                    'assignee_role' => 'Тех. директор', 'assignee_employee_id' => $chief->id,
                    'status' => 'todo', 'priority' => 'medium', 'stage' => 'sales_quiz',
                    'is_manual' => false, 'created_by' => 'system',
                ]);
                if (!$task->save()) throw new \RuntimeException('Не удалось создать задачу назначения');
            } elseif ((int) $task->assignee_employee_id !== (int) $chief->id) {
                $task->assignee_employee_id = $chief->id;
                $task->save(false, ['assignee_employee_id', 'updated_at']);
            }
            $tx->commit();
            if ($chief->user_id) Notification::pushOnce((int) $chief->user_id, 'installer_request', 'Требуется назначить монтажника', [
                'body' => $project->title, 'link' => '/tasks?task=' . $task->id,
                'entity_type' => 'project', 'entity_id' => (int) $project->id,
            ]);
            return ['task_id' => (int) $task->id, 'chief_employee_id' => (int) $chief->id];
        } catch (\Throwable $e) { $tx->rollBack(); throw $e; }
    }

    public static function assign(Project $project, int $employeeId): array
    {
        $employee = Employee::findOne($employeeId);
        if (!$employee) {
            throw new BadRequestHttpException('Монтажник не найден');
        }
        $hasInstallationTeam = Employee::find()->where(['primary_role' => 'installation_team'])->exists();
        if ($hasInstallationTeam && $employee->primary_role !== 'installation_team') {
            throw new BadRequestHttpException('Выберите сотрудника монтажной бригады');
        }
        if (!$hasInstallationTeam && $employee->primary_role !== 'engineer') {
            throw new BadRequestHttpException('Нет доступных монтажников');
        }

        $tx = Yii::$app->db->beginTransaction();
        try {
            $assignee = ProjectAssignee::findOne(['project_id' => $project->id, 'role_slot' => 'installation_team']);
            if (!$assignee) {
                $assignee = new ProjectAssignee(['project_id' => $project->id, 'role_slot' => 'installation_team']);
            }
            $assignee->employee_id = $employee->id;
            if (!$assignee->save()) {
                throw new \RuntimeException('Не удалось сохранить назначение');
            }

            $sales = ProjectStageData::findOne(['project_id' => $project->id, 'stage' => 'sales']);
            $data = $sales && is_array($sales->data) ? $sales->data : [];
            $data['installer_requested'] = true;
            $data['installer_assigned_id'] = (string) $employee->id;
            $data['installer_assigned_name'] = $employee->name;
            $data['installer_crew_document_ready'] = true;
            if (!$sales) {
                $sales = new ProjectStageData(['project_id' => $project->id, 'stage' => 'sales']);
            }
            $sales->data = $data;
            if (!$sales->save()) {
                throw new \RuntimeException('Не удалось сохранить данные проекта');
            }

            foreach (Task::find()->where(['project_id' => $project->id, 'status' => ['todo', 'in_progress'], 'visibility' => Task::VISIBILITY_ACTIVE])->all() as $task) {
                if (self::isInstallationTask($task)) {
                    $task->assignee_employee_id = $employee->id;
                    $task->save(false, ['assignee_employee_id', 'updated_at']);
                }
            }

            Task::updateAll(['status' => 'done'], [
                'project_id' => $project->id, 'title' => 'Назначение монтажника техдиром',
                'status' => ['todo', 'in_progress'],
            ]);

            $tx->commit();
            if ($employee->user_id) {
                Notification::pushOnce((int) $employee->user_id, 'installer_assignment', 'Вам назначены монтажные задачи', [
                    'body' => $project->title,
                    'link' => '/tasks', 'entity_type' => 'project', 'entity_id' => (int) $project->id,
                ]);
            }
            return ['employee_id' => (int) $employee->id, 'employee_name' => $employee->name];
        } catch (\Throwable $e) {
            $tx->rollBack();
            throw $e;
        }
    }
}
