import { Modal } from '@/components/ui/dialog';
import RuleInformation from '@/components/Common/RuleInformation';
import useQuizRule from '@/hooks/useQuizRule';
import { EventId_to_ServiceType } from '@/assets/constant/eventId';
import { allServices } from './allservicesData';

const TournamentInfoModal = ({ showTournamentInfoModal, setShowTournamentInfoModal, activeInfoService }) => {
  const eventId = Number(activeInfoService) || Number(Object.keys(EventId_to_ServiceType).find((id) => EventId_to_ServiceType[id] === activeInfoService)) || null;
  const { rule, loading, error } = useQuizRule(eventId);
  const otherInfo = eventId ? null : allServices.find((service) => service.serviceType === activeInfoService);
  return <Modal show={showTournamentInfoModal} contentClassName="!z-[1101] !flex !max-h-[calc(100dvh-2rem)] !flex-col !overflow-hidden !rounded-2xl !p-0" onHide={() => setShowTournamentInfoModal(false)}>
    <Modal.Header closeButton className="shrink-0 border-b border-slate-100 px-5 py-4">
      <Modal.Title>{rule?.events || otherInfo?.name || 'কুইজের তথ্য'}</Modal.Title>
    </Modal.Header>
    <Modal.Body className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 [touch-action:pan-y] [-webkit-overflow-scrolling:touch]">
      {eventId ? loading ? <p role="status" className="text-sm text-slate-500">নিয়মাবলী আসছে…</p> : error ? <p role="alert" className="text-sm text-rose-600">{error}</p> : <RuleInformation rule={rule} /> : otherInfo?.details}
    </Modal.Body>
  </Modal>;
};

export default TournamentInfoModal;
