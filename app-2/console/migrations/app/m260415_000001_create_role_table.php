<?php

use yii\db\Migration;

class m260415_000001_create_role_table extends Migration
{
    public function safeUp()
    {
        $tableOptions = $this->db->driverName === 'mysql'
            ? 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB'
            : null;

        $this->createTable('{{%role}}', [
            'id' => $this->primaryKey(),
            'code' => $this->string(50)->notNull()->unique(),
            'title' => $this->string(100)->notNull(),
        ], $tableOptions);

        // Seed default roles
        $roles = [
            ['code' => 'director', 'title' => 'Директор'],
            ['code' => 'deputy_director', 'title' => 'Заместитель директора'],
            ['code' => 'head_manager', 'title' => 'Руководитель отдела'],
            ['code' => 'object_manager', 'title' => 'Менеджер объекта'],
            ['code' => 'engineer', 'title' => 'Инженер'],
            ['code' => 'installer', 'title' => 'Монтажник'],
            ['code' => 'designer', 'title' => 'Проектировщик'],
            ['code' => 'supply_manager', 'title' => 'Менеджер снабжения'],
            ['code' => 'accountant', 'title' => 'Бухгалтер'],
            ['code' => 'warehouse_manager', 'title' => 'Кладовщик'],
            ['code' => 'logistics_manager', 'title' => 'Логист'],
            ['code' => 'admin', 'title' => 'Администратор'],
        ];

        foreach ($roles as $role) {
            $this->insert('{{%role}}', $role);
        }
    }

    public function safeDown()
    {
        $this->dropTable('{{%role}}');
    }
}
