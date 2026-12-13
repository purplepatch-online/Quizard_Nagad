/**
 * Quiz Nickname Generator
 * Ports the 100 curated Quizard gamer nicknames from the .NET backend (QuizNicknameGenerator.cs).
 * Produces names like "Quiz Falcon 15", "Trivia Tiger 284941", "Brain Blitz 10452".
 */

export const QUIZ_NICKNAMES: readonly string[] = [
  'Quiz Falcon', 'Trivia Tiger', 'Brain Blitz', 'Quiz Comet', 'Game Genius',
  'Puzzle Pilot', 'Answer Ace', 'Knowledge Knight', 'Quiz Spark', 'Trivia Titan',
  'Brain Runner', 'Quiz Voyager', 'Puzzle Master', 'Game Ranger', 'Answer Arrow',
  'Quiz Ninja', 'Trivia Fox', 'Brain Beacon', 'Quiz Rocket', 'Puzzle Wizard',
  'Game Champion', 'Answer Hunter', 'Quiz Storm', 'Trivia Hawk', 'Brain Crusher',
  'Quiz Legend', 'Puzzle Panther', 'Game Glider', 'Answer Pro', 'Quiz Phoenix',
  'Trivia Dragon', 'Brain Builder', 'Quiz Ranger', 'Puzzle Scout', 'Game Striker',
  'Answer Wizard', 'Quiz Thunder', 'Trivia Voyager', 'Brain Master', 'Quiz Orbit',
  'Puzzle Runner', 'Game Guardian', 'Answer Falcon', 'Quiz Blaze', 'Trivia Champion',
  'Brain Explorer', 'Quiz Hunter', 'Puzzle Titan', 'Game Phoenix', 'Answer Knight',
  'Quiz Dynamo', 'Trivia Storm', 'Brain Rocket', 'Quiz Panther', 'Puzzle Legend',
  'Game Maverick', 'Answer Comet', 'Quiz Spartan', 'Trivia Spark', 'Brain Voyager',
  'Quiz Guardian', 'Puzzle Hawk', 'Game Wizard', 'Answer Titan', 'Quiz Champion',
  'Trivia Blaze', 'Brain Ninja', 'Quiz Explorer', 'Puzzle Dragon', 'Game Ace',
  'Answer Ranger', 'Quiz Master', 'Trivia Orbit', 'Brain Falcon', 'Quiz Striker',
  'Puzzle Phoenix', 'Game Thunder', 'Answer Voyager', 'Quiz Knight', 'Trivia Runner',
  'Brain Titan', 'Quiz Wizard', 'Puzzle Comet', 'Game Hunter', 'Answer Legend',
  'Trivia Guardian', 'Trivia Master', 'Brain Blaze', 'Quiz Scout', 'Puzzle Champion',
  'Game Falcon', 'Answer Spark', 'Quiz Dragon', 'Trivia Knight', 'Brain Orbit',
  'Quiz Maverick', 'Puzzle Ranger', 'Game Legend', 'Answer Phoenix', 'Quiz Titan',
]

/**
 * Returns a random nickname from the 100-name catalog, formatted with the unique number.
 * Matching: QuizNicknameGenerator.GetRandomName(uniqueNumber) -> $"{name} {uniqueNumber}"
 */
export function getRandomName(uniqueNumber: number): string {
  const index = Math.floor(Math.random() * QUIZ_NICKNAMES.length)
  const name = QUIZ_NICKNAMES[index]
  return `${name} ${uniqueNumber}`
}
