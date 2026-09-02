<?php

use yii\db\Migration;

class m260907_000001_create_document_folder_table extends Migration
{
    public function safeUp()
    {
        $this->createTable('{{%document_folder}}', [
            'id' => $this->primaryKey(), 'project_id' => $this->integer()->notNull(),
            'name' => $this->string(80)->notNull(), 'created_at' => $this->timestamp()->defaultExpression('CURRENT_TIMESTAMP'),
        ]);
        $this->addForeignKey('fk_document_folder_project', '{{%document_folder}}', 'project_id', '{{%project}}', 'id', 'CASCADE');
        $this->createIndex('uq_document_folder_project_name', '{{%document_folder}}', ['project_id', 'name'], true);
        $this->addColumn('{{%file}}', 'folder_id', $this->integer()->null());
        $this->addForeignKey('fk_file_folder', '{{%file}}', 'folder_id', '{{%document_folder}}', 'id', 'SET NULL');
        $this->createIndex('idx_file_folder', '{{%file}}', 'folder_id');
    }

    public function safeDown()
    {
        $this->dropForeignKey('fk_file_folder', '{{%file}}'); $this->dropIndex('idx_file_folder', '{{%file}}'); $this->dropColumn('{{%file}}', 'folder_id');
        $this->dropForeignKey('fk_document_folder_project', '{{%document_folder}}'); $this->dropTable('{{%document_folder}}');
    }
}
