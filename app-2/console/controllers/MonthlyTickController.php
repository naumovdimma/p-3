<?php

namespace console\controllers;

use backend\controllers\MonthlyProjectController;
use backend\models\Employee;
use backend\models\MonthlyProject;
use backend\models\MonthlyServiceCycle;
use backend\models\Notification;
use yii\console\Controller;
use yii\console\ExitCode;

/**
 * Monthly-services scheduler.
 *
 * Runs the same logic as the client-side tick() used to run:
 *   - creates a cycle when billing_day has passed and no cycle exists for current month
 *   - marks payment_status = 'overdue' when payment_deadline_days elapsed
 *   - completes projects past their contract_end_date
 *   - sets renewal_notified flag 45 days before contract_end_date
 *
 * Cron: register at a suitable interval (hourly is enough), e.g.:
 *   0 * * * *   php /path/to/backend/yii monthly-tick/run >> /var/log/monthly-tick.log 2>&1
 */
class MonthlyTickController extends Controller
{
    public function actionRun(): int
    {
        $createdCycles = 0;
        $overdueMarked = 0;
        $today = new \DateTimeImmutable('now');
        $dayMs = 86400;

        /** @var MonthlyProject[] $projects */
        $projects = MonthlyProject::find()
            ->where(['not in', 'status', ['completed']])
            ->all();

        foreach ($projects as $p) {
            // Расторгнутые договоры закрываем и больше не биллим.
            if ($p->lifecycle_state === 'terminated') {
                if ($p->status !== 'completed') {
                    $p->status = 'completed';
                    $p->save(false);
                }
                continue;
            }
            // Приостановленные договоры не биллим, но продолжаем следить за просрочками.
            $suspended = $p->lifecycle_state === 'suspended';

            $endDate = $p->contract_end_date ? new \DateTimeImmutable($p->contract_end_date) : null;
            if ($endDate && $today > $endDate) {
                $p->status = 'completed';
                $p->save(false);
                continue;
            }

            if (!in_array($p->status, ['work_start', 'first_month', 'recurring', 'payment'], true)) {
                continue;
            }

            $y = (int) $today->format('Y');
            $m = (int) $today->format('n');
            $daysInMonth = (int) $today->format('t');
            $billingDay = min((int) ($p->billing_day ?: 30), $daysInMonth);

            $exists = MonthlyProjectController::cycleCovering($p, $y, $m) !== null;

            if (!$suspended && !$exists && (int) $today->format('j') >= $billingDay) {
                $isFirst = !MonthlyServiceCycle::find()->where(['monthly_project_id' => $p->id])->exists();
                $months = $p->periodMonths();
                $c = new MonthlyServiceCycle();
                $c->monthly_project_id = (int) $p->id;
                $c->period_year = $y;
                $c->period_month = $m;
                $c->period_months = $months;
                $c->billing_date = $today->format('Y-m-d');
                // Тариф берём тот, что действует на дату выставления, а не текущий.
                $c->amount = $p->tariffAt($today->format('Y-m-d')) * $months;
                $c->is_first = $isFirst;
                $c->save(false);
                $createdCycles++;

                if (in_array($p->status, ['work_start', 'first_month'], true)) {
                    $p->status = 'recurring';
                }
            }

            // Overdue detection.
            $cycles = MonthlyServiceCycle::find()->where(['monthly_project_id' => $p->id])->all();
            foreach ($cycles as $c) {
                if ($c->paid) {
                    continue;
                }
                $billing = new \DateTimeImmutable($c->billing_date);
                $days = (int) floor(($today->getTimestamp() - $billing->getTimestamp()) / $dayMs);
                if ($days > (int) $p->payment_deadline_days) {
                    if ($p->payment_status !== 'overdue') {
                        $overdueMarked++;
                    }
                    $p->payment_status = 'overdue';
                    $this->notifyMonthly(
                        $p,
                        'monthly_payment_overdue',
                        "Просрочена оплата ТО: {$p->title}",
                        'Счёт от ' . $c->billing_date . ' не оплачен (' . $days . ' дн.)',
                        ['chief_accountant', 'accountant', 'director']
                    );
                }
            }

            if ($endDate) {
                $diff = (int) floor(($endDate->getTimestamp() - $today->getTimestamp()) / $dayMs);
                if ($diff <= 45 && $diff > 0) {
                    if (!$p->renewal_notified) {
                        $p->renewal_notified = true;
                    }
                    $this->notifyMonthly(
                        $p,
                        'monthly_renewal',
                        "Перезаключение договора ТО: {$p->title}",
                        'До окончания договора ' . $diff . ' дн. (' . $p->contract_end_date . ')',
                        ['head_manager', 'object_manager', 'director', 'deputy_director'],
                        72
                    );
                }
            }

            if ($p->force_majeure) {
                $this->notifyMonthly(
                    $p,
                    'monthly_force_majeure',
                    "Форс-мажор на объекте: {$p->title}",
                    'Требуется реакция сервисной службы',
                    ['service_engineer', 'tech_director', 'director'],
                    12
                );
            }

            $p->save(false);
        }

        $this->stdout("monthly-tick: cycles=$createdCycles overdue=$overdueMarked notifications={$this->notified}\n");
        return ExitCode::OK;
    }

    private int $notified = 0;

    /**
     * Notifies the assigned engineer (if any) plus the given fallback roles.
     */
    private function notifyMonthly(
        MonthlyProject $p,
        string $type,
        string $title,
        string $body,
        array $roles,
        int $withinHours = 24
    ): void {
        $extra = [
            'body' => $body,
            'link' => "/monthly?project={$p->id}",
            'entity_type' => $type,
            'entity_id' => (int) $p->id,
        ];

        try {
            if ($p->engineer_id) {
                $emp = Employee::findOne((int) $p->engineer_id);
                if ($emp && $emp->user_id && Notification::pushOnce((int) $emp->user_id, $type, $title, $extra, $withinHours)) {
                    $this->notified++;
                }
            }
            $this->notified += Notification::pushToRoles($roles, $type, $title, $extra, $withinHours);
        } catch (\Throwable $e) {
            \Yii::warning('notifyMonthly failed: ' . $e->getMessage(), __METHOD__);
        }
    }
}
