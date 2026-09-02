<?php

namespace console\controllers;

use backend\models\Employee;
use backend\models\Notification;
use backend\models\Project;
use backend\models\ProjectAssignee;
use backend\models\StageDeadline;
use backend\models\Task;
use yii\console\Controller;
use yii\console\ExitCode;

/**
 * Risk digest: turns the operational risks the dashboard computes into real
 * notifications for the people responsible.
 *
 *   - stage deadline overdue / due within 3 days
 *   - task deadline overdue
 *
 * Cron (once a day is enough):
 *   0 6 * * *   php /path/to/backend/yii risk-digest/run >> /var/log/risk-digest.log 2>&1
 */
class RiskDigestController extends Controller
{
    private const MANAGEMENT_ROLES = ['director', 'deputy_director', 'head_manager', 'object_manager'];
    private const SOON_DAYS = 3;

    public function actionRun(): int
    {
        $sent = 0;
        $today = new \DateTimeImmutable('today');

        $sent += $this->stageDeadlines($today);
        $sent += $this->taskDeadlines($today);

        $this->stdout("risk-digest: notifications=$sent\n");
        return ExitCode::OK;
    }

    private function daysLeft(\DateTimeImmutable $today, string $date): ?int
    {
        try {
            $d = new \DateTimeImmutable($date);
        } catch (\Throwable $e) {
            return null;
        }
        return (int) $today->diff($d)->format('%r%a');
    }

    private function stageDeadlines(\DateTimeImmutable $today): int
    {
        $sent = 0;
        $closed = ['completed', 'cancelled'];

        /** @var StageDeadline[] $rows */
        $rows = StageDeadline::find()->all();
        foreach ($rows as $row) {
            $project = Project::findOne((int) $row->project_id);
            if (!$project || in_array($project->column, $closed, true)) {
                continue;
            }
            // Only the deadline of the stage the project currently sits on matters.
            if ($row->stage !== $project->column) {
                continue;
            }
            $days = $this->daysLeft($today, (string) $row->deadline);
            if ($days === null || $days > self::SOON_DAYS) {
                continue;
            }

            $title = $days < 0
                ? "Просрочен срок этапа: {$project->title}"
                : "Срок этапа истекает: {$project->title}";
            $body = $days < 0
                ? 'Просрочка ' . abs($days) . ' дн. (до ' . $row->deadline . ')'
                : 'Осталось ' . $days . ' дн. (до ' . $row->deadline . ')';
            $extra = [
                'body' => $body,
                'link' => "/?project={$project->id}",
                'entity_type' => 'project_stage_deadline',
                'entity_id' => (int) $project->id,
            ];

            $sent += $this->notifyProjectOwners((int) $project->id, 'stage_deadline', $title, $extra);
        }
        return $sent;
    }

    private function taskDeadlines(\DateTimeImmutable $today): int
    {
        $sent = 0;
        /** @var Task[] $tasks */
        $tasks = Task::find()
            ->where(['not', ['status' => 'done']])
            ->andWhere(['visibility' => Task::VISIBILITY_ACTIVE])
            ->andWhere(['not', ['deadline' => null]])
            ->andWhere(['<', 'deadline', $today->format('Y-m-d')])
            ->all();

        foreach ($tasks as $t) {
            $project = Project::findOne((int) $t->project_id);
            $days = $this->daysLeft($today, (string) $t->deadline);
            $extra = [
                'body' => ($project ? $project->title . ' — ' : '') . 'просрочка ' . abs((int) $days) . ' дн.',
                'link' => "/tasks?task={$t->id}",
                'entity_type' => 'task_overdue',
                'entity_id' => (int) $t->id,
            ];
            $sent += Notification::pushToRoles(
                [$t->assignee_role],
                'task_overdue',
                "Просрочена задача: {$t->title}",
                $extra,
                72
            );
        }
        return $sent;
    }

    /**
     * Notifies the project's assigned managers; falls back to management roles
     * when nobody is assigned yet.
     */
    private function notifyProjectOwners(int $projectId, string $type, string $title, array $extra): int
    {
        $sent = 0;
        $userIds = [];
        try {
            $assignees = ProjectAssignee::find()
                ->where(['project_id' => $projectId, 'role_slot' => ['head_manager', 'object_manager']])
                ->all();
            foreach ($assignees as $a) {
                $emp = Employee::findOne((int) $a->employee_id);
                if ($emp && $emp->user_id) {
                    $userIds[(int) $emp->user_id] = true;
                }
            }
        } catch (\Throwable $e) {
            \Yii::warning('notifyProjectOwners failed: ' . $e->getMessage(), __METHOD__);
        }

        if (empty($userIds)) {
            return Notification::pushToRoles(self::MANAGEMENT_ROLES, $type, $title, $extra, 24);
        }
        foreach (array_keys($userIds) as $uid) {
            if (Notification::pushOnce($uid, $type, $title, $extra, 24)) {
                $sent++;
            }
        }
        return $sent;
    }
}
