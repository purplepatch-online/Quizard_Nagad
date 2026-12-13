import { FaBrain } from 'react-icons/fa';
import styles from './QuizLoading.module.css';

export default function QuizLoading({ error, onExit }) {
  return <div className={styles.stage}>
    <div className={styles.card} role={error ? 'alert' : 'status'} aria-live="polite" aria-busy={!error}>
      <div className={styles.emblem} aria-hidden="true">
        {!error && <span className={styles.orbit} />}
        <FaBrain size={34} />
      </div>
      <h2>{error ? 'কুইজ শুরু করা যায়নি' : 'আপনার প্রশ্ন সাজানো হচ্ছে'}</h2>
      <p>{error || 'একটু অপেক্ষা করুন, কুইজ শুরু হচ্ছে…'}</p>
      {!error && <div className={styles.dots} aria-hidden="true"><i /><i /><i /></div>}
      {error && <button type="button" className="clay-btn-purple" onClick={onExit}>হোমে ফিরুন</button>}
    </div>
  </div>;
}
