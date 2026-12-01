import type { QuizQuestion } from './domain';

export type QuizEditState={has_attempts:boolean;can_edit_questions:boolean;can_correct_answer:boolean};
export function parseQuizEditState(value:unknown):QuizEditState {
  if(!value||typeof value!=='object'||!('has_attempts' in value)||typeof value.has_attempts!=='boolean'||
    !('can_edit_questions' in value)||value.can_edit_questions!==!value.has_attempts||
    !('can_correct_answer' in value)||value.can_correct_answer!==value.has_attempts)throw Error('Estado de edición del cuestionario inválido');
  return {has_attempts:value.has_attempts,can_edit_questions:!value.has_attempts,can_correct_answer:value.has_attempts};
}
// La selección se conserva por índice mientras se edita; nunca por texto (que puede estar vacío o repetido temporalmente).
export type QuestionDraft={question_type:QuizQuestion['question_type'];question:string;options:string[];correct:number[];trueFalse:boolean;value:number};
export const blankQuestion=():QuestionDraft=>({question_type:'SINGLE',question:'',options:['',''],correct:[],trueFalse:true,value:1});
export function draftFromQuestion(q:QuizQuestion):QuestionDraft {
  const options=Array.isArray(q.options)?q.options.map(String):['',''];
  const correct=Array.isArray(q.correct_answer)?q.correct_answer.map(String):[String(q.correct_answer)];
  return {question_type:q.question_type,question:q.question,options,correct:q.question_type==='TRUE_FALSE'?[]:options.flatMap((o,i)=>correct.includes(o)?[i]:[]),trueFalse:q.correct_answer===true,value:Number(q.value)};
}
export function toggleCorrect(draft:QuestionDraft,index:number,checked:boolean):QuestionDraft {
  if(index<0||index>=draft.options.length)return draft;
  return {...draft,correct:draft.question_type==='SINGLE'?(checked?[index]:[]):checked?[...new Set([...draft.correct,index])]:draft.correct.filter(i=>i!==index)};
}
export function removeOption(draft:QuestionDraft,index:number):QuestionDraft {
  if(draft.options.length<=2||index<0||index>=draft.options.length)return draft;
  return {...draft,options:draft.options.filter((_,i)=>i!==index),correct:draft.correct.filter(i=>i!==index).map(i=>i>index?i-1:i)};
}
function selectedAnswer(draft:QuestionDraft,options:string[]):string|string[]|boolean {
  if(draft.question_type==='TRUE_FALSE')return draft.trueFalse;
  const indexes=[...new Set(draft.correct)];
  if(indexes.some(i=>!Number.isInteger(i)||i<0||i>=options.length))throw Error('Selecciona respuestas válidas.');
  if(draft.question_type==='SINGLE'){
    if(indexes.length!==1)throw Error('Selecciona una respuesta correcta.');
    return options[indexes[0]];
  }
  if(indexes.length<2)throw Error('Selecciona al menos dos respuestas correctas.');
  return indexes.map(i=>options[i]);
}
/** Corrección histórica: mantener exactamente los textos originales (sin trim ni cambio de opciones). */
export function correctionAnswer(draft:QuestionDraft){return selectedAnswer(draft,draft.options);}
export function questionPayload(draft:QuestionDraft,manual:boolean,order:number){
  if(!draft.question.trim())throw Error('Escribe el enunciado.');
  const options=draft.question_type==='TRUE_FALSE'?null:draft.options.map(o=>o.trim());
  if(options&&(options.length<2||options.some(o=>!o)||new Set(options).size!==options.length))throw Error('Escribe al menos dos opciones distintas y no vacías.');
  if(manual&&(!Number.isFinite(draft.value)||draft.value<=0))throw Error('El valor de la pregunta debe ser mayor que cero.');
  return {question_type:draft.question_type,question:draft.question.trim(),options,correct_answer:selectedAnswer(draft,options??[]),value:manual?draft.value:1,order};
}
