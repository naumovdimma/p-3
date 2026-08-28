<?php
use yii\db\Migration;

/** Stage 5 development-only catalog schema. No existing table is altered. */
class m260902_000001_create_shared_catalog_tables extends Migration
{
    private function auditColumns(): array { return [
        'status' => $this->string(20)->notNull()->defaultValue('draft'),
        'sort_order' => $this->integer()->notNull()->defaultValue(0),
        'created_at' => $this->dateTime()->notNull()->defaultExpression('CURRENT_TIMESTAMP'),
        'updated_at' => $this->dateTime()->notNull()->defaultExpression('CURRENT_TIMESTAMP'),
        'created_by' => $this->integer(), 'updated_by' => $this->integer(),
    ]; }
    public function safeUp()
    {
        $audit = $this->auditColumns();
        $this->createTable('{{%legal_entity}}', array_merge(['id'=>$this->primaryKey(), 'name'=>$this->string(255)->notNull(), 'full_name'=>$this->string(500), 'inn'=>$this->string(32)->notNull(), 'kpp'=>$this->string(32), 'ogrn'=>$this->string(32), 'address'=>$this->string(500), 'phone'=>$this->string(100), 'email'=>$this->string(255), 'bank_name'=>$this->string(255), 'bik'=>$this->string(32), 'account'=>$this->string(64), 'corr_account'=>$this->string(64), 'signer_title'=>$this->string(255), 'signer_name'=>$this->string(255), 'vat_note'=>$this->string(255), 'note'=>$this->text(), 'is_default'=>$this->boolean()->notNull()->defaultValue(false)], $audit));
        $this->createTable('{{%checklist_template}}', array_merge(['id'=>$this->primaryKey(), 'name'=>$this->string(255)->notNull(), 'system'=>$this->string(80)->notNull()], $audit));
        $this->createTable('{{%checklist_item}}', array_merge(['id'=>$this->primaryKey(), 'template_id'=>$this->integer()->notNull(), 'title'=>$this->string(500)->notNull(), 'requires_photo'=>$this->boolean()->notNull()->defaultValue(false), 'requires_serial'=>$this->boolean()->notNull()->defaultValue(false), 'hidden_works'=>$this->boolean()->notNull()->defaultValue(false)], $audit));
        $this->createTable('{{%document_template}}', array_merge(['id'=>$this->primaryKey(), 'name'=>$this->string(120)->notNull(), 'type'=>$this->string(120)->notNull(), 'description'=>$this->text()], $audit));
        foreach (['legal_entity','checklist_template','document_template'] as $table) $this->createIndex("idx_{$table}_status_order", "{{%$table}}", ['status','sort_order']);
        $this->createIndex('idx_checklist_item_template_order', '{{%checklist_item}}', ['template_id','sort_order']);
        $this->addForeignKey('fk_checklist_item_template', '{{%checklist_item}}', 'template_id', '{{%checklist_template}}', 'id', 'CASCADE', 'CASCADE');
        // Only metadata is seeded; no files or generator implementation is involved.
        foreach ([['Счёт на оплату','invoice','PDF-генератор счёта'],['Договор подряда','contract','PDF-генератор договора'],['Акт монтажа','mounting_act','Кодовый PDF-генератор акта']] as $i=>$row) $this->insert('{{%document_template}}', ['name'=>$row[0],'type'=>$row[1],'description'=>$row[2],'status'=>'published','sort_order'=>$i+1]);
    }
    public function safeDown()
    {
        $this->dropForeignKey('fk_checklist_item_template', '{{%checklist_item}}');
        $this->dropTable('{{%checklist_item}}'); $this->dropTable('{{%checklist_template}}'); $this->dropTable('{{%document_template}}'); $this->dropTable('{{%legal_entity}}');
    }
}
