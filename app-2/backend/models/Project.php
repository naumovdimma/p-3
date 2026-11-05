<?php

namespace backend\models;

use yii\db\ActiveRecord;
use yii\db\ActiveQuery;

class Project extends ActiveRecord
{
    public static function tableName(): string
    {
        return '{{%project}}';
    }

    public function rules(): array
    {
        return [
            [['title', 'client_name', 'request_number'], 'required'],
            ['request_number', 'string', 'max' => 50],
            ['request_number', 'unique'],
            ['title', 'string', 'max' => 255],
            ['client_name', 'string', 'max' => 255],
            ['client_phone', 'string', 'max' => 50],
            ['client_email', 'string', 'max' => 255],
            ['client_inn', 'string', 'max' => 20],
            ['client_bik', 'string', 'max' => 20],
            ['client_account', 'string', 'max' => 30],
            ['client_comment', 'string'],
            ['lead_channel', 'string', 'max' => 50],
            ['address', 'string'],
            ['priority', 'in', 'range' => ['low', 'medium', 'high', 'critical']],
            ['column', 'string', 'max' => 50],
            ['deadline', 'date', 'format' => 'php:Y-m-d'],
            ['notes', 'string'],
            ['project_folder_url', 'string', 'max' => 1000],
            [['lead_id', 'object_id'], 'integer'],
            ['sites', 'safe'],
        ];
    }

    public function beforeSave($insert): bool
    {
        if (is_array($this->sites)) {
            $this->sites = json_encode($this->sites, JSON_UNESCAPED_UNICODE);
        }
        return parent::beforeSave($insert);
    }

    public function afterFind(): void
    {
        parent::afterFind();
        if (is_string($this->sites) && $this->sites !== '') {
            $decoded = json_decode($this->sites, true);
            if (is_array($decoded)) {
                $this->sites = $decoded;
            }
        }
    }

    public function getAssignees(): ActiveQuery
    {
        return $this->hasMany(ProjectAssignee::class, ['project_id' => 'id'])->with('employee');
    }

    public function getStageData(): ActiveQuery
    {
        return $this->hasMany(ProjectStageData::class, ['project_id' => 'id']);
    }

    public function getTimeline(): ActiveQuery
    {
        return $this->hasMany(ProjectTimeline::class, ['project_id' => 'id'])->orderBy(['created_at' => SORT_DESC]);
    }

    public function getTasks(): ActiveQuery
    {
        return $this->hasMany(Task::class, ['project_id' => 'id'])
            ->andOnCondition(['visibility' => Task::VISIBILITY_ACTIVE]);
    }

    public function getComments(): ActiveQuery
    {
        return $this->hasMany(Comment::class, ['entity_id' => 'id'])->andOnCondition(['entity_type' => 'project']);
    }

    public function getFiles(): ActiveQuery
    {
        return $this->hasMany(File::class, ['project_id' => 'id']);
    }

    public function getQuestionnaire(): ActiveQuery
    {
        return $this->hasOne(Questionnaire::class, ['project_id' => 'id']);
    }

    public function getStageDeadlines(): ActiveQuery
    {
        return $this->hasMany(StageDeadline::class, ['project_id' => 'id']);
    }

    public function extraFields(): array
    {
        return ['assignees', 'stageData', 'timeline', 'tasks', 'comments', 'files', 'questionnaire', 'stageDeadlines'];
    }
}
