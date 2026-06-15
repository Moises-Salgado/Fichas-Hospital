import StatusBadge from './StatusBadge.jsx';

export default function StageTimeline({ stages = [], selectedStageId, onSelectStage }) {
  return (
    <div className="timeline">
      {stages.map((stage) => (
        <button
          key={stage.id}
          type="button"
          className={`timeline-item ${stage.is_current ? 'current' : ''} ${selectedStageId === stage.id ? 'selected' : ''}`}
          onClick={() => onSelectStage?.(stage.id)}
        >
          <div className="timeline-order">{stage.stage_order}</div>
          <div>
            <strong>{stage.name}</strong>
            <p>{stage.responsible_role}</p>
            <StatusBadge status={stage.review_status} />
          </div>
        </button>
      ))}
    </div>
  );
}
