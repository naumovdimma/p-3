<?php

use yii\db\Migration;

class m261009_000001_create_contract_file_pair_table extends Migration
{
    public function safeUp(): void
    {
        $this->createTable('{{%contract_file_pair}}', [
            'request_id' => $this->string(36)->notNull(),
            'payload_hash' => $this->char(64)->notNull(),
            'entity_type' => $this->string(50)->notNull(),
            'entity_id' => $this->bigInteger()->notNull(),
            'pdf_file_id' => $this->bigInteger()->notNull(),
            'docx_file_id' => $this->bigInteger()->notNull(),
            'created_at' => $this->timestamp()->notNull()->defaultExpression('CURRENT_TIMESTAMP'),
        ]);

        $this->addPrimaryKey('pk_contract_file_pair', '{{%contract_file_pair}}', 'request_id');
        $this->createIndex('uq_contract_file_pair_pdf', '{{%contract_file_pair}}', 'pdf_file_id', true);
        $this->createIndex('uq_contract_file_pair_docx', '{{%contract_file_pair}}', 'docx_file_id', true);
        $this->addForeignKey(
            'fk_contract_file_pair_pdf',
            '{{%contract_file_pair}}',
            'pdf_file_id',
            '{{%file}}',
            'id',
            'CASCADE',
        );
        $this->addForeignKey(
            'fk_contract_file_pair_docx',
            '{{%contract_file_pair}}',
            'docx_file_id',
            '{{%file}}',
            'id',
            'CASCADE',
        );
        $this->createIndex('idx_contract_file_pair_entity', '{{%contract_file_pair}}', ['entity_type', 'entity_id']);
    }

    public function safeDown(): void
    {
        $this->dropTable('{{%contract_file_pair}}');
    }
}
