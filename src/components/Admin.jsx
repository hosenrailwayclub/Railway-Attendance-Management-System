import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs } from 'firebase/firestore';
import { Link } from 'react-router-dom';

function Admin({ user }) {
  const [events, setEvents] = useState([]);
  const [attendanceData, setAttendanceData] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchEventsAndAttendance();
  }, []);

  const processEvents = (items) => {
    // 1. 学校行事を除外（タイトルに [ または ［ が含まれているもの）
    const filtered = items.filter(ev => {
      const title = ev.summary || "";
      return !title.includes('[') && !title.includes('［');
    });

    // 2. 「部活」イベント（または【】で囲まれたイベント）と「活動内容」イベントを分ける
    const isMainEvent = (summary) => {
      const s = summary || "";
      return s.includes("部活") || (s.includes("【") && s.includes("】"));
    };
    const mains = filtered.filter(ev => isMainEvent(ev.summary));
    const activities = filtered.filter(ev => !isMainEvent(ev.summary));
    
    // 3. 活動内容をメインイベントに合体
    const processed = mains.map(mainEv => {
      const mainDate = mainEv.start?.date || (mainEv.start?.dateTime && mainEv.start.dateTime.split('T')[0]);
      if (!mainDate) return mainEv;
      
      const sameDayActivities = activities.filter(act => {
        const actDate = act.start?.date || (act.start?.dateTime && act.start.dateTime.split('T')[0]);
        return actDate === mainDate;
      });
      
      if (sameDayActivities.length > 0) {
        const actSummaries = sameDayActivities.map(act => act.summary).join(' / ');
        const existingDesc = mainEv.description ? mainEv.description + '\n' : '';
        return { ...mainEv, description: existingDesc + actSummaries };
      }
      return mainEv;
    });

    // 最後に日付順にソート（合体処理で順番が崩れる可能性を考慮）
    return processed.sort((a, b) => {
      const dateA = new Date(a.start?.dateTime || a.start?.date).getTime();
      const dateB = new Date(b.start?.dateTime || b.start?.date).getTime();
      return dateA - dateB;
    });
  };

  const fetchEventsAndAttendance = async () => {
    setLoading(true);
    const API_KEY = import.meta.env.VITE_GOOGLE_CALENDAR_API_KEY;
    const CALENDAR_ID = import.meta.env.VITE_GOOGLE_CALENDAR_ID;
    
    let fetchedEvents = [];
    if (API_KEY && CALENDAR_ID && !API_KEY.includes('ここに')) {
      try {
        const now = new Date().toISOString();
        const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID)}/events?key=${API_KEY}&timeMin=${now}&singleEvents=true&orderBy=startTime&maxResults=50`;
        const response = await fetch(url);
        const data = await response.json();
        if (data.items) {
          fetchedEvents = processEvents(data.items);
        }
      } catch (error) {
        console.error("カレンダー取得エラー:", error);
      }
    }

    setEvents(fetchedEvents);

    if (db) {
      const allAtt = {};
      for (const ev of fetchedEvents) {
        try {
          const colRef = collection(db, 'events', ev.id, 'attendance');
          const snapshot = await getDocs(colRef);
          const attList = [];
          snapshot.forEach(doc => {
            attList.push(doc.data());
          });
          allAtt[ev.id] = attList;
        } catch (err) {
          console.error("出欠データ取得エラー", err);
        }
      }
      setAttendanceData(allAtt);
    }

    setLoading(false);
  };

  const formatDate = (start) => {
    if (!start) return '';
    const date = new Date(start.dateTime || start.date);
    return date.toLocaleDateString('ja-JP', { month: 'short', day: 'numeric', weekday: 'short' });
  };

  return (
    <div className="app-container">
      <div className="glass-panel">
        <div className="header">
          <div className="title-area">
            <img src="/logo.png" alt="Hosen Railway Club Logo" className="club-logo" />
            <h1>📋 管理者: 出欠リスト</h1>
          </div>
          <Link to="/" className="btn btn-outline" style={{textDecoration: 'none'}}>ホームへ戻る</Link>
        </div>

        {loading ? (
          <div className="loading-spinner"></div>
        ) : (
          <div>
            {events.length === 0 && <p>予定がありません。</p>}
            {events.map(ev => {
              const attendees = attendanceData[ev.id] || [];
              const attendCount = attendees.filter(a => a.status === 'attend').length;
              const absentCount = attendees.filter(a => a.status === 'absent').length;

              return (
                <div key={ev.id} style={{marginBottom: '3rem'}}>
                  <h2 style={{borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.5rem', marginBottom: '1rem', fontSize: '1.2rem'}}>
                    {formatDate(ev.start)} - {ev.summary} 
                    <span style={{fontSize: '0.9rem', color: 'var(--text-muted)', marginLeft: '1rem'}}>
                      (出席: {attendCount}名 / 欠席: {absentCount}名)
                    </span>
                  </h2>
                  
                  {ev.description && (
                    <p style={{color: 'var(--text-muted)', marginBottom: '1rem', whiteSpace: 'pre-line'}}>
                      <strong>活動内容: </strong>{ev.description}
                    </p>
                  )}

                  {attendees.length > 0 ? (
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>生徒名</th>
                          <th>ステータス</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attendees.map((att, i) => (
                          <tr key={i}>
                            <td>{att.userName}</td>
                            <td>
                              <span className={`status-badge ${att.status === 'attend' ? 'status-attend' : 'status-absent'}`}>
                                {att.status === 'attend' ? '出席' : '欠席'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p style={{color: 'var(--text-muted)'}}>まだ回答がありません。</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default Admin;
