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

final class DesignerAssignmentService
{
    private const PNR_ITEMS = ['Настройка оборудования', 'Связь со станцией мониторинга', 'Интеграция с ОСО/СОУЭ', 'Программирование сценариев', 'Резервирование канала', 'Проверка сценариев'];

    public static function request(Project $project): array
    {
        $director = Employee::find()->where(['primary_role' => 'tech_director'])->orderBy(['id' => SORT_ASC])->one();
        if (!$director) throw new BadRequestHttpException('Не найден технический директор');
        $tx = Yii::$app->db->beginTransaction();
        try {
            self::saveProduction($project, ['designer_requested' => true]);
            $task = Task::find()->where(['project_id' => $project->id, 'title' => 'Назначение проектировщика техдиром'])->andWhere(['status' => ['todo', 'in_progress']])->one();
            if (!$task) {
                $task = new Task(['project_id' => $project->id, 'title' => 'Назначение проектировщика техдиром', 'assignee_role' => 'Тех. директор', 'assignee_employee_id' => $director->id, 'status' => 'todo', 'priority' => 'medium', 'stage' => 'production', 'is_manual' => false, 'created_by' => 'system']);
                if (!$task->save()) throw new \RuntimeException('Не удалось создать задачу назначения');
            }
            $tx->commit();
            if ($director->user_id) Notification::pushOnce((int) $director->user_id, 'designer_request', 'Требуется назначить проектировщика', ['body' => $project->title, 'link' => '/tasks?task=' . $task->id, 'entity_type' => 'project', 'entity_id' => (int) $project->id]);
            return ['task_id' => (int) $task->id];
        } catch (\Throwable $e) { $tx->rollBack(); throw $e; }
    }

    public static function assign(Project $project, int $employeeId): array
    {
        $production = ProjectStageData::findOne(['project_id' => $project->id, 'stage' => 'production']);
        $productionData = $production && is_array($production->data) ? $production->data : [];
        // Existing assignments created before the two-step flow remain
        // editable; only a new assignment must originate from a request.
        if (empty($productionData['designer_requested']) && empty($productionData['designer_assignee_id'])) {
            throw new BadRequestHttpException('Сначала отправьте запрос на назначение проектировщика');
        }

        $employee = Employee::findOne($employeeId);
        if (!$employee || $employee->primary_role !== 'designer') throw new BadRequestHttpException('Выберите проектировщика');
        $tx = Yii::$app->db->beginTransaction();
        try {
            $link = ProjectAssignee::findOne(['project_id' => $project->id, 'role_slot' => 'designer']) ?: new ProjectAssignee(['project_id' => $project->id, 'role_slot' => 'designer']);
            $link->employee_id = $employee->id;
            if (!$link->save()) throw new \RuntimeException('Не удалось сохранить назначение');
            self::saveProduction($project, ['designer_requested' => true, 'designer_assignee_id' => (string) $employee->id, 'designer_assignee_name' => $employee->name, 'design_task_created' => true]);
            foreach (self::PNR_ITEMS as $title) {
                $task = Task::findOne(['project_id' => $project->id, 'title' => 'ПНР: ' . $title, 'stage' => 'commissioning', 'is_manual' => false]) ?: new Task(['project_id' => $project->id, 'title' => 'ПНР: ' . $title, 'status' => 'todo', 'priority' => 'medium', 'stage' => 'commissioning', 'is_manual' => false, 'created_by' => 'designer-assignment']);
                $task->assignee_role = 'Инженер ПНР';
                $task->assignee_employee_id = $employee->id;
                if (!$task->save()) throw new \RuntimeException('Не удалось назначить задачу ПНР');
            }
            Task::updateAll(['status' => 'done'], ['project_id' => $project->id, 'title' => 'Назначение проектировщика техдиром', 'status' => ['todo', 'in_progress']]);
            $tx->commit();
            if ($employee->user_id) Notification::pushOnce((int) $employee->user_id, 'designer_assignment', 'Вам назначены задачи ПНР', ['body' => $project->title, 'link' => '/tasks', 'entity_type' => 'project', 'entity_id' => (int) $project->id]);
            return ['employee_id' => (int) $employee->id, 'employee_name' => $employee->name];
        } catch (\Throwable $e) { $tx->rollBack(); throw $e; }
    }

    public static function unassign(Project $project): void
    {
        ProjectAssignee::deleteAll(['project_id' => $project->id, 'role_slot' => 'designer']);
        self::saveProduction($project, ['designer_assignee_id' => null, 'designer_assignee_name' => null, 'design_task_created' => false]);
        Task::updateAll(['assignee_employee_id' => null], ['project_id' => $project->id, 'stage' => 'commissioning', 'is_manual' => false, 'status' => ['todo', 'in_progress']]);
    }

    private static function saveProduction(Project $project, array $patch): void
    {
        $row = ProjectStageData::findOne(['project_id' => $project->id, 'stage' => 'production']) ?: new ProjectStageData(['project_id' => $project->id, 'stage' => 'production']);
        $row->data = array_merge(is_array($row->data) ? $row->data : [], $patch);
        if (!$row->save()) throw new \RuntimeException('Не удалось сохранить данные проектирования');
    }
}
