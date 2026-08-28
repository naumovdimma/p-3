<?php

use yii\db\Migration;

class m260901_000001_create_catalog_price_item_table extends Migration
{
    public function safeUp()
    {
        $this->createTable('{{%catalog_price_item}}', [
            'id' => $this->primaryKey(),
            'code' => $this->string(80)->notNull()->unique(),
            'name' => $this->string(500)->notNull(),
            'category' => $this->string(80)->notNull(),
            'unit' => $this->string(50)->notNull(),
            'price' => $this->decimal(14, 2)->notNull(),
            'vat_note' => $this->string(255),
            'status' => $this->string(20)->notNull()->defaultValue('draft'),
            'sort_order' => $this->integer()->notNull()->defaultValue(0),
            'created_at' => $this->dateTime()->notNull()->defaultExpression('CURRENT_TIMESTAMP'),
            'updated_at' => $this->dateTime()->notNull()->defaultExpression('CURRENT_TIMESTAMP'),
        ]);
        $this->createIndex('idx_catalog_price_status_category', '{{%catalog_price_item}}', ['status', 'category']);
        // Development seed: the former static XLSX-derived working catalog. No production seed is run by this migration.
        $items = [
            ['eq-1','РСПИ ПАК Стрелец Мониторинг исп.2Т запрограммированный на адрес Объекта','price-equipment','комплект',299376,'Срок поставки 40 рабочих дней'],
            ['eq-2','Комплект Блока акустического оповещения БАО-300','price-equipment','комплект',297500,'Срок поставки 20 рабочих дней'],
            ['eq-3','Доп. коллинеарная выносная антенна (включая настенное крепление, до 30 м антенного кабеля)','price-equipment','комплект',16500,''],
            ['eq-4','Блок управления универсальный БУУ-02 П-166Ц','price-equipment','комплект',229500,''],
            ['eq-5','БСМС-VT исп.К — Блок сопряжения для организации резервного канала связи','price-equipment','комплект',208700,''],
            ['eq-6','Блок ТАНДЕМ — Устройство оконечное объектовое «Стрелец-Интеграл»','price-equipment','комплект',103680,''],
            ['int-1','Оформление документации для получения протокола о сопряжении ОСО с РСО в ГБУ «Система 112»','price-integration','комплекс',15000,''],
            ['int-2','Расходные материалы','price-integration','комплект',6980,''], ['int-3','Монтажные и пусконаладочные работы','price-integration','комплекс',25820,''],
            ['ins-1','Оформление документации и помощь при сдаче в ГБУ Система 112','price-installation','комплекс',15000,''], ['ins-2','Расходные материалы','price-installation','комплект',6400,''],
            ['ins-3','Работы по монтажу и пусконаладке «Стрелец-Мониторинг» исп.2Т (с прокладкой до 5 м силового кабеля)','price-installation','комплекс',56550,''], ['ins-4','Работы по установке доп. коллинеарной выносной антенны (включая прокладку антенного кабеля до 30 м)','price-installation','комплекс',23800,''],
            ['des-1','Разработка проектной документации РСО','price-design','комплекс',48500,'Срок разработки 30 рабочих дней'], ['des-2','Разработка проектной документации на установку объектовой системы передачи извещений о пожаре','price-design','комплекс',45900,'Срок разработки 30 рабочих дней'],
            ['mt-1','ТО РСПИ','price-maintenance','услуга',5140,'Стоимость за календарный месяц'], ['mt-2','ТО системы сопряжения','price-maintenance','услуга',5000,'Стоимость за календарный месяц'],
            ['ch-1','Предоставление резервного канала системы передачи извещений (СПИ)','price-channels','канал',4150,'РСПИ'], ['ch-2','Разовый платеж за организацию VPN-канала','price-channels','канал',30000,'РСО'], ['ch-3','Ежемесячная абонентская плата за канал связи (основной и резервный)','price-channels','канал',15000,'РСО, стоимость за месяц'],
        ];
        foreach ($items as $i => $item) $this->insert('{{%catalog_price_item}}', ['code'=>$item[0], 'name'=>$item[1], 'category'=>$item[2], 'unit'=>$item[3], 'price'=>$item[4], 'vat_note'=>$item[5], 'status'=>'published', 'sort_order'=>$i+1]);
    }
    public function safeDown() { $this->dropTable('{{%catalog_price_item}}'); }
}
