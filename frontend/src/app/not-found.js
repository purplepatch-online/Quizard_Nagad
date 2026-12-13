import Link from 'next/link';
import styles from '../styles/not-found.module.css';

/**
 * Custom 404 Not Found page for the Quizard application.
 * This is a standalone page wrapped only by the root layout.
 */
export default function NotFound() {
  return (
    <div className={styles.container}>
      {/* Decorative blobs for atmosphere */}
      <div className={`${styles.blob} ${styles.blob1}`}></div>
      <div className={`${styles.blob} ${styles.blob2}`}></div>

      <img src="/logo512.png" alt="Quizard Logo" className={styles.logo} />

      <h1 className={styles.errorCode}>404</h1>

      <h2 className={styles.title}>
        পৃষ্ঠাটি পাওয়া যায়নি 
        <span style={{ display: 'block', fontSize: '18px', fontWeight: 'normal', opacity: '0.8' }}>
          Page Not Found
        </span>
      </h2>

      <p className={styles.description}>
        দুঃখিত, আপনি যে পৃষ্ঠাটি খুঁজছিলেন তা খুঁজে পাওয়া যাচ্ছে না। মূল পাতায় ফিরে গিয়ে আবার চেষ্টা করুন।
      </p>

      <Link href="/" className={styles.homeButton}>
        হোমপেজে ফিরে যান (Back to Home)
      </Link>
    </div>
  );
}
