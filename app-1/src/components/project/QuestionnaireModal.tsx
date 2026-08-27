// This file is kept for backwards compatibility but the questionnaire
// is now rendered via QuestionnairePanel (side panel stepper).
// Re-export the panel so existing imports don't break.
export { QuestionnairePanel as QuestionnaireModal } from './QuestionnairePanel';
