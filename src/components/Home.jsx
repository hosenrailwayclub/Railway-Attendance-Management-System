import React, { useState, useEffect } from 'react';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, setDoc, getDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { Link } from 'react-router-dom';

const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
const getFirstDayOfMonth = (year, month) => new Date(year, month, 1).getDay();

function PollCalendar({ poll, myVotes, onVote }) {
  const [calDate, setCalDate] = useState(() => {
    if (poll.candidates && poll.candidates.length > 0) {
      const [m] = poll.candidates[0].split('/').map(Number);
      const now = new Date();
      return new Date(now.getFullYear(), m - 1, 1);
    }
    return new Date();
  });
  const [selectedDate, setSelectedDate] = useState(null);

  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);

  const days = [];
  const dayNames = ['日', '月', '火', '水', '木', '金', '土'];
  
  for (let i = 0; i < 7; i++) {
    days.push(<div key={`header-${i}`} className="cal-header-day">{dayNames[i]}</div>);
  }
  for (let i = 0; i < firstDay; i++) {
    days.push(<div key={`empty-${i}`} className="cal-day empty"></div>);
  }
  
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${month + 1}/${d}`;
    const isCandidate = poll.candidates.includes(dateStr);
    const myAnswer = myVotes[dateStr];
    const isSelected = selectedDate === dateStr;
    
    let className = 'cal-day';
    if (isCandidate) {
      className += ' candidate';
      if (myAnswer === '〇') className += ' vote-o';
      if (myAnswer === '×') className += ' vote-x';
      if (myAnswer === '△') className += ' vote-triangle';
    }
    if (isSelected) className += ' cal-day-active';

    const handleClick = () => {
      if (!isCandidate) return;
      setSelectedDate(isSelected ? null : dateStr);
    };

    days.push(
      <div 
        key={`day-${d}`} 
        className={className}
        onClick={handleClick}
        style={isCandidate ? {cursor: 'pointer'} : {}}
      >
        {d}
      </div>
    );
  }

  const prevMonth = () => { setCalDate(new Date(year, month - 1, 1)); setSelectedDate(null); };
  const nextMonth = () => { setCalDate(new Date(year, month + 1, 1)); setSelectedDate(null); };

  const handleVoteBtn = (answer) => {
    if (!selectedDate) return;
    const currentAnswer = myVotes[selectedDate];
    onVote(poll.id, selectedDate, currentAnswer === answer ? null : answer);
  };

  return (
    <div className="calendar-container" style={{background: 'rgba(0,0,0,0.2)'}}>
      <div className="calendar-header">
        <button type="button" className="calendar-nav-btn" onClick={prevMonth}>◀</button>
        <strong style={{fontSize: '1.2rem'}}>{year}年 {month + 1}月</strong>
        <button type="button" className="calendar-nav-btn" onClick={nextMonth}>▶</button>
      </div>
      <div className="calendar-grid">
        {days}
      </div>
      <div style={{marginTop: '0.8rem', fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', gap: '1rem', justifyContent: 'center'}}>
        <span><span style={{display:'inline-block', width:'12px',height:'12px',background:'var(--success-color)',borderRadius:'2px'}}></span> 〇</span>
        <span><span style={{display:'inline-block', width:'12px',height:'12px',background:'#f59e0b',borderRadius:'2px'}}></span> △</span>
        <span><span style={{display:'inline-block', width:'12px',height:'12px',background:'var(--danger-color)',borderRadius:'2px'}}></span> ×</span>
      </div>
      {selectedDate && (
        <div style={{marginTop: '1rem', padding: '1rem', background: 'rgba(0,0,0,0.3)', borderRadius: '8px', border: '1px solid var(--primary-color)'}}>
          <div style={{marginBottom: '0.8rem', fontWeight: 'bold', textAlign: 'center', fontSize: '1.1rem'}}>{selectedDate} の回答</div>
          <div style={{display: 'flex', gap: '0.5rem', justifyContent: 'center'}}>
            <button
              className={`btn ${myVotes[selectedDate] === '〇' ? 'btn-success' : 'btn-outline'}`}
              style={{flex: 1, maxWidth: '100px', fontSize: '1.2rem'}}
              onClick={() => handleVoteBtn('〇')}
            >〇</button>
            <button
              className={`btn ${myVotes[selectedDate] === '△' ? '' : 'btn-outline'}`}
              style={{flex: 1, maxWidth: '100px', fontSize: '1.2rem', ...(myVotes[selectedDate] === '△' ? {background: '#f59e0b', color: '#fff', borderColor: '#f59e0b'} : {})}}
              onClick={() => handleVoteBtn('△')}
            >△</button>
            <button
              className={`btn ${myVotes[selectedDate] === '×' ? 'btn-danger' : 'btn-outline'}`}
              style={{flex: 1, maxWidth: '100px', fontSize: '1.2rem'}}
              onClick={() => handleVoteBtn('×')}
            >×</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Home({ user }) {
  const VISIBLE_EVENT_COUNT = 6;
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [attendance, setAttendance] = useState({});
  const [polls, setPolls] = useState([]);
  const [myPollVotes, setMyPollVotes] = useState({});

  useEffect(() => {
    fetchEvents();
    fetchPollsAndMyVotes();
  }, []);

  const fetchPollsAndMyVotes = async () => {
    if (!db || !user) return;
    try {
      const q = query(collection(db, 'polls'), where('isActive', '==', true));
      const querySnapshot = await getDocs(q);
      const fetchedPolls = [];
      querySnapshot.forEach(doc => {
        fetchedPolls.push({ id: doc.id, ...doc.data() });
      });
      fetchedPolls.sort((a, b) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return timeB - timeA;
      });
      setPolls(fetchedPolls);

      const myVotes = {};
      const voteSnaps = await Promise.all(
        fetchedPolls.map(async (poll) => {
          const voteDocId = `${poll.id}_${user.uid}`;
          const voteSnap = await getDoc(doc(db, 'poll_votes', voteDocId));
          return { pollId: poll.id, voteSnap };
        })
      );
      voteSnaps.forEach(({ pollId, voteSnap }) => {
        if (voteSnap.exists()) {
          myVotes[pollId] = voteSnap.data().votes || {};
        }
      });
      setMyPollVotes(myVotes);
    } catch (err) {
      console.error("投票データ取得エラー:", err);
    }
  };

  const handlePollVote = async (pollId, date, answer) => {
    if (!db || !user) return;
    try {
      const prevVotes = myPollVotes[pollId] || {};
      const newVotes = { ...prevVotes };
      if (answer === null) {
        delete newVotes[date];
      } else {
        newVotes[date] = answer;
      }
      setMyPollVotes(prev => ({ ...prev, [pollId]: newVotes }));

      const voteDocId = `${pollId}_${user.uid}`;
      await setDoc(doc(db, 'poll_votes', voteDocId), {
        pollId: pollId,
        userEmail: user.email,
        userName: user.displayName,
        votes: newVotes,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      console.error("投票保存エラー:", err);
      alert("投票の保存に失敗しました。");
    }
  };

  const processEvents = (items) => {
    const filtered = items.filter(ev => {
      const title = ev.summary || "";
      return !title.includes('[') && !title.includes('［');
    });

    const isMainEvent = (summary) => {
      const s = summary || "";
      return s.includes("部活") || (s.includes("【") && s.includes("】"));
    };
    const mains = filtered.filter(ev => isMainEvent(ev.summary));
    const activities = filtered.filter(ev => !isMainEvent(ev.summary));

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
      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID)}/events?key=${API_KEY}&timeMin=${now}&singleEvents=true&orderBy=startTime&maxResults=20&fields=items(id,summary,description,start,end)`;

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error("APIレスポンスエラー");
      }
      const data = await response.json();

      if (data.items) {
        const processed = processEvents(data.items);
        setEvents(processed);
        // 予定一覧は先に表示して、出欠情報は裏で読み込む
        fetchMyAttendance(processed.slice(0, VISIBLE_EVENT_COUNT));
      }
    } catch (error) {
      console.error("カレンダー取得エラー:", error);
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchMyAttendance = async (calendarEvents) => {
    if (!db || !user) return;
    try {
      const myAtt = {};
      const attendanceSnaps = await Promise.all(
        calendarEvents.map(async (ev) => {
          const docRef = doc(db, 'events', ev.id, 'attendance', user.uid);
          const docSnap = await getDoc(docRef);
          return { eventId: ev.id, docSnap };
        })
      );
      attendanceSnaps.forEach(({ eventId, docSnap }) => {
        if (docSnap.exists()) {
          myAtt[eventId] = docSnap.data().status;
        }
      });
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
            
            {polls.length > 0 && (
              <div className="upcoming-events-section" style={{marginBottom: '3rem'}}>
                <h2 className="section-title" style={{color: 'var(--primary-color)'}}>📝 現在募集中の日程調整</h2>
                {polls.map(poll => {
                  const currentVotes = myPollVotes[poll.id] || {};
                  return (
                    <div className="event-card" key={poll.id} style={{border: '1px solid var(--primary-color)'}}>
                      <div className="event-title" style={{marginBottom: '0.5rem'}}>{poll.title}</div>
                      <p style={{fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem'}}>
                        枠線のある日付をタップして 〇 → △ → × を切り替えてください。
                      </p>
                      <PollCalendar poll={poll} myVotes={currentVotes} onVote={handlePollVote} />
                    </div>
                  );
                })}
              </div>
            )}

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
                      {events.slice(1, VISIBLE_EVENT_COUNT).map(ev => {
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
