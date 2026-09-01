<?php

use yii\db\Migration;

class m260906_000001_add_uploader_employee_to_file extends Migration
{
    public function safeUp()
    {
        $this->addColumn('{{%file}}', 'uploaded_by_employee_id', $this->integer()->null());
        $this->createIndex('idx_file_uploader_employee', '{{%file}}', 'uploaded_by_employee_id');
        $this->addForeignKey('fk_file_uploader_employee', '{{%file}}', 'uploaded_by_employee_id', '{{%employee}}', 'id', 'SET NULL');
    }

    public function safeDown()
    {
        $this->dropForeignKey('fk_file_uploader_employee', '{{%file}}');
        $this->dropIndex('idx_file_uploader_employee', '{{%file}}');
        $this->dropColumn('{{%file}}', 'uploaded_by_employee_id');
    }
}
