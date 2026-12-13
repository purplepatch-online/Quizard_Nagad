import {test,expect} from 'bun:test'
import {isQuizRoundComplete} from '../src/lib/quizRoundCompletion'
const answers=(...ids:number[])=>ids.map(questionId=>({questionId}))
test('interrupted and empty rounds cannot consume a round',()=>{
 expect(isQuizRoundComplete(3,answers())).toBe(false)
 expect(isQuizRoundComplete(3,answers(1,2))).toBe(false)
 expect(isQuizRoundComplete(0,answers())).toBe(false)
})
test('duplicate clicks cannot stand in for an unanswered question',()=>{
 expect(isQuizRoundComplete(3,answers(1,1,2))).toBe(false)
 expect(isQuizRoundComplete(3,answers(1,2,3,4))).toBe(false)
})
test('every accepted answer completes the round, regardless of correctness',()=>{
 expect(isQuizRoundComplete(3,answers(1,2,3))).toBe(true)
})

test('normal server timeout completes a partially answered round',()=>{
 expect(isQuizRoundComplete(60,answers(1,2,3),true)).toBe(true)
 expect(isQuizRoundComplete(60,answers(),true)).toBe(true)
 expect(isQuizRoundComplete(60,answers(1,2,3),false)).toBe(false)
})
test('timeout cannot make duplicate or malformed answers complete',()=>{
 expect(isQuizRoundComplete(3,answers(1,1),true)).toBe(false)
 expect(isQuizRoundComplete(3,answers(0),true)).toBe(false)
 expect(isQuizRoundComplete(0,answers(),true)).toBe(false)
})
