<?php

namespace console\controllers;

use backend\models\MonthlyProject;
use backend\models\MonthlyServiceCycle;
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

            $exists = MonthlyServiceCycle::find()->where([
                'monthly_project_id' => $p->id,
                'period_year' => $y,
                'period_month' => $m,
            ])->exists();

            if (!$exists && (int) $today->format('j') >= $billingDay) {
                $isFirst = !MonthlyServiceCycle::find()->where(['monthly_project_id' => $p->id])->exists();
                $c = new MonthlyServiceCycle();
                $c->monthly_project_id = (int) $p->id;
                $c->period_year = $y;
                $c->period_month = $m;
                $c->billing_date = $today->format('Y-m-d');
                $c->amount = $p->monthly_amount;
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
                }
            }

            if ($endDate && !$p->renewal_notified) {
                $diff = (int) floor(($endDate->getTimestamp() - $today->getTimestamp()) / $dayMs);
                if ($diff <= 45 && $diff > 0) {
                    $p->renewal_notified = true;
                }
            }

            $p->save(false);
        }

        $this->stdout("monthly-tick: cycles=$createdCycles overdue=$overdueMarked\n");
        return ExitCode::OK;
    }
}
