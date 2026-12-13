"use client";
import React, { useContext } from 'react';
import { Modal } from '@/components/ui/dialog';
import { GiSamaraMosque, GiBrain, GiSoccerBall, GiTrophyCup } from 'react-icons/gi';
import { useRouter } from 'next/navigation';
import { dataContext } from '../../../context/DataContext';
import { fakeRules } from '../../../assets/fakeData/fakeRules';
import activityLogSubmission from '../../../helper/activitylog';
import styles from './QuizSelectModal.module.css';

const QUIZ_META = {
  34:  { Icon: GiSamaraMosque, color: '#22c55e', slug: 'islamic-quiz' },
  75:  { Icon: GiSoccerBall,   color: '#f97316', slug: 'sports' },
  149: { Icon: GiBrain,        color: '#a855f7', slug: 'brain-power' },
  150: { Icon: GiTrophyCup,    color: '#eab308', slug: 'eid-tournament' },
};

const QuizSelectModal = ({ setShowQuizSelectModal }) => {
  const { playerData } = useContext(dataContext);
  const router = useRouter();

  const handleSelect = (eventId) => {
    const meta = QUIZ_META[eventId];
    setShowQuizSelectModal(false);
    activityLogSubmission(`quiz-select-modal-${eventId}`, playerData?.msisdn);
    router.push(`/tournaments/${meta.slug}`);
  };

  return (
    <Modal
      show={true}
      centered
      dialogClassName="modal-dialog"
      contentClassName="modalContentQuizSelectModal"
      onHide={() => setShowQuizSelectModal(false)}
    >
      <Modal.Body style={{ padding: '20px', borderRadius: '16px', backgroundColor: '#fff' }}>
        <div className={styles.header}>
          <h3 className={styles.title}>টুর্নামেন্ট সিলেক্ট করুন</h3>
          <button className={styles.closeBtn} onClick={() => setShowQuizSelectModal(false)}>×</button>
        </div>
        <div className={styles.list}>
          {fakeRules.map((event) => {
            const meta = QUIZ_META[event.id];
            if (!meta) return null;
            const { Icon, color } = meta;
            return (
              <div key={event.id} className={styles.item} onClick={() => handleSelect(event.id)}>
                <div className={styles.iconBadge} style={{ background: color + '22', color }}>
                  <Icon size={22} />
                </div>
                <span className={styles.label}>{event.events}</span>
              </div>
            );
          })}
        </div>
      </Modal.Body>
    </Modal>
  );
};

export default QuizSelectModal;
