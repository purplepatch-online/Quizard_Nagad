import sql from '../src/db'
import {readFileSync} from 'node:fs'
import {migrateAnalytics} from './migrateAnalytics'

export async function migrateWinnerPrizes(database:any=sql){
  await migrateAnalytics(database)
  await database.unsafe(readFileSync(new URL('../migrations/20261019_winner_prize_categories.sql',import.meta.url),'utf8'))
}

if(import.meta.main){try{await migrateWinnerPrizes();console.log('Winner prize categories schema installed.')}finally{await sql.end()}}
