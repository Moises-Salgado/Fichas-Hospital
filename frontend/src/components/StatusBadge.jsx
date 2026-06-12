const statusClass = {
  Pendiente: 'status-pending',
  'En revisión': 'status-review',
  Aprobado: 'status-approved',
  Observado: 'status-observed',
  Rechazado: 'status-rejected',
  Finalizado: 'status-finalized'
};

export default function StatusBadge({ status }) {
  return <span className={`status ${statusClass[status] || 'status-pending'}`}>{status || 'Pendiente'}</span>;
}
