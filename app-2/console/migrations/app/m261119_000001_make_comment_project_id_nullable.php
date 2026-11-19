<?php

use yii\db\Migration;

/**
 * Комментарии адресуются полиморфной парой entity_type/entity_id, поэтому
 * у комментария к лиду, задаче, ежемесячному проекту или паспорту объекта
 * нет project_id. Историческая колонка project_id остаётся для проектных
 * комментариев, но больше не может быть обязательной.
 */
class m261119_000001_make_comment_project_id_nullable extends Migration
{
    public function safeUp()
    {
        if ($this->db->driverName === 'pgsql') {
            // DROP NOT NULL preserves the existing column type (the production
            // column is bigint) and does not rewrite the table.
            $this->execute('ALTER TABLE {{%comment}} ALTER COLUMN project_id DROP NOT NULL');
            return;
        }

        $this->alterColumn('{{%comment}}', 'project_id', $this->integer()->null());
    }

    public function safeDown()
    {
        $nonProjectComments = (int) $this->db->createCommand(
            'SELECT COUNT(*) FROM {{%comment}} WHERE project_id IS NULL'
        )->queryScalar();

        if ($nonProjectComments > 0) {
            throw new \RuntimeException(
                'Нельзя вернуть NOT NULL: уже есть комментарии без project_id. '
                . 'Удалите их или оставьте колонку nullable.'
            );
        }

        if ($this->db->driverName === 'pgsql') {
            $this->execute('ALTER TABLE {{%comment}} ALTER COLUMN project_id SET NOT NULL');
            return;
        }

        $this->alterColumn('{{%comment}}', 'project_id', $this->integer()->notNull());
    }
}
