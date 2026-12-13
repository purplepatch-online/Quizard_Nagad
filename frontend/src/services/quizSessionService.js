import clientFetch from '@/lib/clientFetch';
import { baseUrl } from '../context/DataContext.js';

/**
 * Quiz Session & Real-Time Redis Click Streaming Service
 *
 * Provides sub-millisecond click telemetry and session lifecycle management
 * for the .NET backend + Redis real-time quiz architecture.
 */

/**
 * Initializes a live tournament round session in Redis (quizard:session:{userId}:{eventId}:{round})
 */
export const startQuizSession = async ({
  eventId,
  roundNumber,
  allocatedTime = 180,
  questionCount = 0,
  subTopic = null,
  token
}) => {
  if (!token || !eventId) return null;

  try {
    const res = await clientFetch.post(
      `${baseUrl}/api/participant/quiz_session_start`,
      {
        eventId: Number(eventId),
        roundNumber: Number(roundNumber),
        allocatedTime: Number(allocatedTime),
        questionCount: Number(questionCount),
        subTopic: subTopic || null,
      },
      {
        headers: {
          Authorization: `Token ${token}`,
          'Content-Type': 'application/json',
        },
        timeout: 4000,
      }
    );
    return res.data;
  } catch (err) {
    throw err;
  }
};

/**
 * Submit an answer and await the server's authoritative score and feedback.
 */
export const recordQuizClick = async ({
  eventId,
  roundNumber,
  questionId,
  selectedOption,
  clientElapsedSeconds,
  token
}) => {
  if (!token || !eventId || !questionId) throw new Error('Missing quiz session or question.');

  const payload = {
    eventId: Number(eventId),
    roundNumber: Number(roundNumber),
    questionId: Number(questionId),
    selectedOption: String(selectedOption),
    clientElapsedSeconds: Number(clientElapsedSeconds) || 0,
  };

  const response = await clientFetch.post(
    `${baseUrl}/api/participant/quizplay_click`,
    payload,
    {
      headers: {
        Authorization: `Token ${token}`,
        'Content-Type': 'application/json',
      },
      timeout: 2500,
    }
  );
  if (!response.data?.success) throw new Error(response.data?.message || 'Answer could not be verified.');
  return response.data;
};

/**
 * Fetches the current session state verified by Redis
 */
export const getQuizSessionState = async ({ eventId, roundNumber, token }) => {
  if (!token || !eventId) return null;

  try {
    const res = await clientFetch.get(
      `${baseUrl}/api/participant/quiz_session_state?eventId=${eventId}&roundNumber=${roundNumber}`,
      {
        headers: { Authorization: `Token ${token}` },
        timeout: 3000,
      }
    );
    return res.data;
  } catch (err) {
    return null;
  }
};
