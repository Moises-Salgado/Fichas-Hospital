import StatusBadge from './StatusBadge.jsx';

export default function StageTimeline({ stages = [] }) {
  return (
    <div className="timeline">
      {stages.map((stage) => (
        <div key={stage.id} className={`timeline-item ${stage.is_current ? 'current' : ''}`}>
          <div className="timeline-order">{stage.stage_order}</div>
          <div>
            <strong>{stage.name}</strong>
            <p>{stage.responsible_role}</p>
            <StatusBadge status={stage.review_status} />
          </div>
        </div>
      ))}
    </div>
  );
}
