'use client';
import { TabBar, useApi, fmtD, Loading } from '../ui';
export default function Card() {
  const { data } = useApi('/api/v1/member/card');
  if (!data) return <Loading />;
  return (
    <div>
      <div className="mobhead"><div className="big">Membership card</div><div className="mut sm">{data.gym}</div></div>
      <div style={{ padding: '0 18px' }}>
        <div className="qrcard" style={{ marginTop: 14, textAlign: 'center' }}>
          <div className="sm" style={{ opacity: .85 }}>{data.gym.toUpperCase()}</div>
          <div style={{ fontSize: 20, fontWeight: 800, margin: '6px 0 14px' }}>{data.name}</div>
          <div style={{ background: '#fff', borderRadius: 16, padding: 14, display: 'inline-block' }}>
            <img src={data.qr} alt="Membership QR" width={220} height={220} />
          </div>
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 14, textAlign: 'left' }}>
            <div><div className="sm" style={{ opacity: .8 }}>Member</div><b>{data.number}</b></div>
            <div><div className="sm" style={{ opacity: .8 }}>Plan</div><b>{data.plan || '-'}</b></div>
            <div><div className="sm" style={{ opacity: .8 }}>Valid till</div><b>{fmtD(data.ends_on)}</b></div>
          </div>
        </div>
        <p className="sm mut" style={{ marginTop: 14, textAlign: 'center' }}>Show this QR at the front desk to check in. It is unique to you; do not share it.</p>
      </div>
      <TabBar />
    </div>
  );
}
