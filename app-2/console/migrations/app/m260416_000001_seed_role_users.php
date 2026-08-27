<?php

use yii\db\Migration;

class m260416_000001_seed_role_users extends Migration
{
    public function safeUp()
    {
        $roles = [
            ['code' => 'director',          'username' => 'director',          'name' => 'Иванов Пётр Сергеевич'],
            ['code' => 'deputy_director',   'username' => 'deputy',            'name' => 'Смирнова Анна Владимировна'],
            ['code' => 'head_manager',      'username' => 'head_manager',      'name' => 'Козлов Дмитрий Андреевич'],
            ['code' => 'object_manager',    'username' => 'object_manager',    'name' => 'Новикова Елена Игоревна'],
            ['code' => 'engineer',          'username' => 'engineer',          'name' => 'Морозов Алексей Николаевич'],
            ['code' => 'installer',         'username' => 'installer',         'name' => 'Волков Сергей Павлович'],
            ['code' => 'designer',          'username' => 'designer',          'name' => 'Лебедева Мария Олеговна'],
            ['code' => 'supply_manager',    'username' => 'supply',            'name' => 'Соколов Артём Викторович'],
            ['code' => 'accountant',        'username' => 'accountant',        'name' => 'Попова Татьяна Юрьевна'],
            ['code' => 'warehouse_manager', 'username' => 'warehouse',         'name' => 'Михайлов Олег Дмитриевич'],
            ['code' => 'logistics_manager', 'username' => 'logistics',         'name' => 'Фёдорова Ирина Александровна'],
            ['code' => 'admin',             'username' => 'admin',             'name' => 'Администратор Системы'],
        ];

        $now = time();
        $passwordHash = Yii::$app->security->generatePasswordHash('password123');

        foreach ($roles as $r) {
            $authKey = Yii::$app->security->generateRandomString();

            $this->insert('{{%user}}', [
                'username'      => $r['username'],
                'email'         => $r['username'] . '@p-3.ru',
                'password_hash' => $passwordHash,
                'auth_key'      => $authKey,
                'status'        => 10,
                'created_at'    => $now,
                'updated_at'    => $now,
            ]);

            $userId = $this->db->getLastInsertID();

            $this->insert('{{%employee}}', [
                'name'         => $r['name'],
                'primary_role' => $r['code'],
                'email'        => $r['username'] . '@p-3.ru',
                'phone'        => null,
                'user_id'      => $userId,
                'created_at'   => date('Y-m-d H:i:s', $now),
                'updated_at'   => date('Y-m-d H:i:s', $now),
            ]);
        }
    }

    public function safeDown()
    {
        $usernames = [
            'director', 'deputy', 'head_manager', 'object_manager',
            'engineer', 'installer', 'designer', 'supply',
            'accountant', 'warehouse', 'logistics', 'admin',
        ];

        foreach ($usernames as $u) {
            $row = (new \yii\db\Query())->from('{{%user}}')->where(['username' => $u])->one();
            if ($row) {
                $this->delete('{{%employee}}', ['user_id' => $row['id']]);
                $this->delete('{{%user}}', ['id' => $row['id']]);
            }
        }
    }
}
