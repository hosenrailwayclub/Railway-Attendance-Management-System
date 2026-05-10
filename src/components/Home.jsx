import React, { useState, useEffect } from 'react';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { Link } from 'react-router-dom';

function Home({ user }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [attendance, setAttendance] = useState({});

  useEffect(() => {
    fetchEvents();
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

  const fetchEvents = async () => {
    setLoading(true);
    const API_KEY = import.meta.env.VITE_GOOGLE_CALENDAR_API_KEY;
    const CALENDAR_ID = import.meta.env.VITE_GOOGLE_CALENDAR_ID;

    if (!API_KEY || !CALENDAR_ID || API_KEY.includes('ここに')) {
      setEvents([]);
      setLoading(false);
      return;
    }

    try {
      const now = new Date().toISOString();
      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID)}/events?key=${API_KEY}&timeMin=${now}&singleEvents=true&orderBy=startTime&maxResults=50`;

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error("APIレスポンスエラー");
      }
      const data = await response.json();

      if (data.items) {
        const processed = processEvents(data.items);
        setEvents(processed);
        await fetchMyAttendance(processed);
      }
    } catch (error) {
      console.error("カレンダー取得エラー:", error);
    }
    setLoading(false);
  };

  const fetchMyAttendance = async (calendarEvents) => {
    if (!db || !user) return;
    try {
      const myAtt = {};
      for (const ev of calendarEvents) {
        const docRef = doc(db, 'events', ev.id, 'attendance', user.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          myAtt[ev.id] = docSnap.data().status;
        }
      }
      setAttendance(myAtt);
    } catch (error) {
      console.error("出欠データ取得エラー:", error);
    }
  };

  const handleAttendance = async (eventId, status) => {
    if (!db) {
      setAttendance(prev => ({ ...prev, [eventId]: status }));
      return;
    }
    try {
      const docRef = doc(db, 'events', eventId, 'attendance', user.uid);
      await setDoc(docRef, {
        status: status,
        userName: user.displayName,
        email: user.email,
        updatedAt: new Date().toISOString()
      });
      setAttendance(prev => ({ ...prev, [eventId]: status }));
    } catch (error) {
      console.error("保存エラー:", error);
      alert("保存に失敗しました。");
    }
  };

  const handleLogout = () => {
    if (auth) signOut(auth);
  };

  const formatDate = (start) => {
    if (!start) return '';
    const date = new Date(start.dateTime || start.date);
    return date.toLocaleDateString('ja-JP', { month: 'short', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="app-container">
      <div className="glass-panel">
        <div className="header">
          <div className="title-area">
            <img src="/logo.png" alt="Hosen Railway Club Logo" className="club-logo" />
            <h1>鐵道部 出欠管理</h1>
          </div>
          <div className="user-info">
            <span>{user?.displayName} さん</span>
            <Link to="/admin" className="btn btn-outline" style={{ textDecoration: 'none', fontSize: '0.9rem' }}>管理者画面</Link>
            <button className="btn btn-outline" onClick={handleLogout}>ログアウト</button>
          </div>
        </div>

        {loading ? (
          <div className="loading-spinner"></div>
        ) : (
          <div className="events-container">
            {events.length === 0 ? (
              <p>直近の予定はありません。</p>
            ) : (
              <>
                <div className="next-event-section">
                  <h2 className="section-title">次回の活動</h2>
                  {(() => {
                    const ev = events[0];
                    const isAttending = attendance[ev.id] === 'attend';
                    const isAbsent = attendance[ev.id] === 'absent';
                    return (
                      <div className="event-card next-event-card" key={ev.id}>
                        <div className="event-date">{formatDate(ev.start)}</div>
                        <div className="event-title">{ev.summary}</div>
                        {ev.description && (
                          <div className="event-desc">
                            <strong>活動内容:</strong><br />
                            {ev.description}
                          </div>
                        )}
                        <div className="attendance-actions">
                          <button
                            className={`btn ${isAttending ? 'btn-success' : 'btn-outline'}`}
                            onClick={() => handleAttendance(ev.id, 'attend')}
                          >
                            {isAttending ? '出席予定 ✓' : '出席する'}
                          </button>
                          <button
                            className={`btn ${isAbsent ? 'btn-danger' : 'btn-outline'}`}
                            onClick={() => handleAttendance(ev.id, 'absent')}
                          >
                            {isAbsent ? '欠席予定 ✗' : '欠席する'}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {events.length > 1 && (
                  <div className="upcoming-events-section">
                    <h3 className="section-title" style={{ marginTop: '2rem' }}>今後の予定</h3>
                    <div className="calendar-events">
                      {events.slice(1, 6).map(ev => {
                        const isAttending = attendance[ev.id] === 'attend';
                        const isAbsent = attendance[ev.id] === 'absent';
                        return (
                          <div className="event-card" key={ev.id}>
                            <div className="event-date">{formatDate(ev.start)}</div>
                            <div className="event-title">{ev.summary}</div>
                            {ev.description && (
                              <div className="event-desc">
                                <strong>活動内容:</strong><br />
                                {ev.description}
                              </div>
                            )}
                            <div className="attendance-actions">
                              <button
                                className={`btn ${isAttending ? 'btn-success' : 'btn-outline'}`}
                                onClick={() => handleAttendance(ev.id, 'attend')}
                              >
                                {isAttending ? '出席予定 ✓' : '出席する'}
                              </button>
                              <button
                                className={`btn ${isAbsent ? 'btn-danger' : 'btn-outline'}`}
                                onClick={() => handleAttendance(ev.id, 'absent')}
                              >
                                {isAbsent ? '欠席予定 ✗' : '欠席する'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default Home;
