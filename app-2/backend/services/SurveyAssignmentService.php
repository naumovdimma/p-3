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

/** Owns the manager → technical director → engineer survey workflow. */
final class SurveyAssignmentService
{
    private const REQUEST_TITLE = 'Назначение инженера обследования техдиром';
    private const SURVEY_TITLE = 'Обследование объекта';

    public static function request(Project $project): array
    {
        $director = Employee::find()->where(['primary_role' => 'tech_director'])->orderBy(['id' => SORT_ASC])->one();
        if (!$director) throw new BadRequestHttpException('Не найден технический директор');
        $tx = Yii::$app->db->beginTransaction();
        try {
            self::patchSales($project, ['survey_requested' => true]);
            $task = Task::find()->where(['project_id' => $project->id, 'title' => self::REQUEST_TITLE])
                ->andWhere(['status' => ['todo', 'in_progress']])->one();
            if (!$task) {
                $task = new Task(['project_id' => $project->id, 'title' => self::REQUEST_TITLE,
                    'assignee_role' => 'Тех. директор', 'assignee_employee_id' => $director->id,
                    'status' => 'todo', 'priority' => 'medium', 'stage' => 'sales_quiz',
                    'is_manual' => false, 'created_by' => 'system']);
                if (!$task->save()) throw new \RuntimeException('Не удалось создать задачу назначения');
            }
            $tx->commit();
            if ($director->user_id) Notification::pushOnce((int) $director->user_id, 'survey_request',
                'Требуется назначить инженера обследования', ['body' => $project->title, 'link' => '/tasks?task=' . $task->id,
                'entity_type' => 'project', 'entity_id' => (int) $project->id]);
            return ['task_id' => (int) $task->id];
        } catch (\Throwable $e) { $tx->rollBack(); throw $e; }
    }

    public static function assign(Project $project, int $employeeId): array
    {
        $employee = Employee::findOne($employeeId);
        if (!$employee || $employee->primary_role !== 'engineer') throw new BadRequestHttpException('Выберите инженера');
        $tx = Yii::$app->db->beginTransaction();
        try {
            $link = ProjectAssignee::findOne(['project_id' => $project->id, 'role_slot' => 'survey_engineer'])
                ?: new ProjectAssignee(['project_id' => $project->id, 'role_slot' => 'survey_engineer']);
            $link->employee_id = $employee->id;
            if (!$link->save()) throw new \RuntimeException('Не удалось сохранить назначение');
            self::patchSales($project, ['survey_requested' => true, 'survey_engineer_id' => (string) $employee->id,
                'survey_engineer_name' => $employee->name]);
            $task = Task::findOne(['project_id' => $project->id, 'title' => self::SURVEY_TITLE, 'is_manual' => false])
                ?: new Task(['project_id' => $project->id, 'title' => self::SURVEY_TITLE, 'status' => 'todo',
                    'priority' => 'medium', 'stage' => 'sales_quiz', 'is_manual' => false, 'created_by' => 'survey-assignment']);
            $task->assignee_role = 'Инженер';
            $task->assignee_employee_id = $employee->id;
            if (!$task->save()) throw new \RuntimeException('Не удалось назначить задачу обследования');
            Task::updateAll(['status' => 'done'], ['project_id' => $project->id, 'title' => self::REQUEST_TITLE,
                'status' => ['todo', 'in_progress']]);
            $tx->commit();
            if ($employee->user_id) Notification::pushOnce((int) $employee->user_id, 'survey_assignment',
                'Вам назначено обследование объекта', ['body' => $project->title, 'link' => '/tasks',
                'entity_type' => 'project', 'entity_id' => (int) $project->id]);
            return ['employee_id' => (int) $employee->id, 'employee_name' => $employee->name];
        } catch (\Throwable $e) { $tx->rollBack(); throw $e; }
    }

    public static function unassign(Project $project): void
    {
        ProjectAssignee::deleteAll(['project_id' => $project->id, 'role_slot' => 'survey_engineer']);
        self::patchSales($project, ['survey_engineer_id' => null, 'survey_engineer_name' => null]);
        Task::updateAll(['assignee_employee_id' => null], ['project_id' => $project->id, 'title' => self::SURVEY_TITLE, 'status' => ['todo', 'in_progress']]);
    }

    private static function patchSales(Project $project, array $patch): void
    {
        $row = ProjectStageData::findOne(['project_id' => $project->id, 'stage' => 'sales'])
            ?: new ProjectStageData(['project_id' => $project->id, 'stage' => 'sales']);
        $row->data = array_merge(is_array($row->data) ? $row->data : [], $patch);
        if (!$row->save()) throw new \RuntimeException('Не удалось сохранить данные обследования');
    }
}
