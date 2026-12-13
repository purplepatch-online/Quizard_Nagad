/**
 * @typedef {Object} QuizItem
 * @property {number} item_id - Unique ID of the quiz item
 * @property {string} item_name - Machine name of the item
 * @property {string} eventName - Display name of the event
 * @property {string} [variant] - Optional styling variant (e.g., 'premium')
 * @property {string} image_url - URL of the item's banner image
 */

/**
 * Collection of quiz items available in the application.
 * @type {QuizItem[]}
 */
const items = [{
  item_id: 34,
  item_name: "Daily",
  eventName: "ইসলামিক কুইজ",
  item_category_id: 3500,
  item_variant_id: 'tournament1',
  image_url: 'https://quizard.live/banners/main/ramadan.jpg'
}, {
  item_id: 75,
  item_name: "Sports",
  eventName: "স্পোর্টস কুইজ",
  item_category_id: 3500,
  item_variant_id: 'tournament2',
  image_url: 'https://quizard.live/banners/main/sports.jpg'
}, {
  item_id: 150,
  item_name: "Tournament",
  eventName: "কুইজ টুর্নামেন্ট",
  item_category_id: 3500,
  item_variant_id: 'tournament3',
  image_url: 'https://quizard.live/banners/main/eidTournament.jpg'
}, {
  item_id: 149,
  item_name: "BCS",
  eventName: "বিসিএস কুইজ",
  item_category_id: 3500,
  item_variant_id: 'tournament4',
  image_url: 'https://quizard.live/banners/main/brainPower.jpg'
}]

/**
 * Retrieve a quiz item by its unique identifier.
 * 
 * @param {number|string} id - The unique ID of the item.
 * @returns {QuizItem|Object} The matching item or an empty object if not found.
 */
export const getItemById = (id) => items.find(item => String(item.item_id) === String(id)) || {};

/**
 * Retrieve a quiz item by its machine name.
 * 
 * @param {string} name - The machine name of the item.
 * @returns {QuizItem|Object} The matching item or an empty object if not found.
 */
export const getItemByName = (name) => items.find(item => item.item_name === name) || {};
