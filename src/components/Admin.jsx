import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { Link } from 'react-router-dom';

function Admin({ user }) {
  const [events, setEvents] = useState([]);
  const [attendanceData, setAttendanceData] = useState({});
  const [loading, setLoading] = useState(false);

  // --- 新規追加: 管理者パスワードと投票機能用の状態 ---
  const [adminPassword, setAdminPassword] = useState('');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState('attendance'); // 'attendance' or 'polls'
  const [polls, setPolls] = useState([]);
  const [pollVotes, setPollVotes] = useState({});
  const [newPollTitle, setNewPollTitle] = useState('');
  const [newPollCandidates, setNewPollCandidates] = useState([]);
  const [adminCalDate, setAdminCalDate] = useState(new Date());
  const [passwordError, setPasswordError] = useState('');
  // ----------------------------------------------------

  useEffect(() => {
    if (isAdminAuthenticated) {
      fetchEventsAndAttendance();
      fetchPollsAndVotes();
    }
  }, [isAdminAuthenticated]);

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    const envPassword = import.meta.env.VITE_ADMIN_PASSWORD;
    if (!envPassword || adminPassword === envPassword) {
      setIsAdminAuthenticated(true);
      setPasswordError('');
    } else {
      setPasswordError('パスワードが間違っています。');
    }
  };

  const fetchPollsAndVotes = async () => {
    if (!db) return;
    try {
      const pollsSnapshot = await getDocs(collection(db, 'polls'));
      const fetchedPolls = [];
      pollsSnapshot.forEach(doc => {
        fetchedPolls.push({ id: doc.id, ...doc.data() });
      });
      // Sort by creation time descending (we might not have createdAt if created manually, so fallback to id or timestamp)
      fetchedPolls.sort((a, b) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return timeB - timeA;
      });
      setPolls(fetchedPolls);

      const votesSnapshot = await getDocs(collection(db, 'poll_votes'));
      const votesData = {}; // pollId -> [vote_docs]
      votesSnapshot.forEach(doc => {
        const data = doc.data();
        if (!votesData[data.pollId]) votesData[data.pollId] = [];
        votesData[data.pollId].push(data);
      });
      setPollVotes(votesData);
    } catch (err) {
      console.error("投票データ取得エラー:", err);
    }
  };

  const handleCreatePoll = async (e) => {
    e.preventDefault();
    if (!newPollTitle || newPollCandidates.length === 0) return;
    if (!db) return;
    
    const sortedCandidates = [...newPollCandidates].sort((a, b) => {
      const [mA, dA] = a.split('/').map(Number);
      const [mB, dB] = b.split('/').map(Number);
      if (mA !== mB) return mA - mB;
      return dA - dB;
    });

    try {
      await addDoc(collection(db, 'polls'), {
        title: newPollTitle,
        description: "",
        candidates: sortedCandidates,
        isActive: true,
        createdAt: serverTimestamp()
      });
      setNewPollTitle('');
      setNewPollCandidates([]); // Refresh
      fetchPollsAndVotes();
    } catch (err) {
      console.error("投票作成エラー:", err);
    }
  };

  const toggleCandidateDate = (dateStr) => {
    setNewPollCandidates(prev => {
      if (prev.includes(dateStr)) return prev.filter(d => d !== dateStr);
      return [...prev, dateStr];
    });
  };

  const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (year, month) => new Date(year, month, 1).getDay();

  const renderAdminCalendar = () => {
    const year = adminCalDate.getFullYear();
    const month = adminCalDate.getMonth();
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
      const isSelected = newPollCandidates.includes(dateStr);
      days.push(
        <div 
          key={`day-${d}`} 
          className={`cal-day ${isSelected ? 'selected' : ''}`}
          onClick={() => toggleCandidateDate(dateStr)}
        >
          {d}
        </div>
      );
    }

    const prevMonth = () => setAdminCalDate(new Date(year, month - 1, 1));
    const nextMonth = () => setAdminCalDate(new Date(year, month + 1, 1));

    const selectAllMonth = () => {
      const allDates = [];
      for (let d = 1; d <= daysInMonth; d++) {
        allDates.push(`${month + 1}/${d}`);
      }
      setNewPollCandidates(prev => {
        const existing = prev.filter(d => !allDates.includes(d));
        return [...existing, ...allDates];
      });
    };

    const deselectAllMonth = () => {
      const allDates = [];
      for (let d = 1; d <= daysInMonth; d++) {
        allDates.push(`${month + 1}/${d}`);
      }
      setNewPollCandidates(prev => prev.filter(d => !allDates.includes(d)));
    };

    return (
      <div className="calendar-container">
        <div className="calendar-header">
          <button type="button" className="calendar-nav-btn" onClick={prevMonth}>◀</button>
          <strong style={{fontSize: '1.2rem'}}>{year}年 {month + 1}月</strong>
          <button type="button" className="calendar-nav-btn" onClick={nextMonth}>▶</button>
        </div>
        <div style={{display: 'flex', gap: '0.5rem', marginBottom: '0.8rem'}}>
          <button type="button" className="btn btn-outline" style={{flex: 1, fontSize: '0.8rem', padding: '0.4rem'}} onClick={selectAllMonth}>この月を全選択</button>
          <button type="button" className="btn btn-outline" style={{flex: 1, fontSize: '0.8rem', padding: '0.4rem'}} onClick={deselectAllMonth}>この月を全解除</button>
        </div>
        <div className="calendar-grid">
          {days}
        </div>
      </div>
    );
  };

  const handleTogglePollStatus = async (pollId, currentStatus) => {
    if (!db) return;
    try {
      const pollRef = doc(db, 'polls', pollId);
      await updateDoc(pollRef, { isActive: !currentStatus });
      fetchPollsAndVotes();
    } catch (err) {
      console.error("ステータス変更エラー:", err);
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

  if (!isAdminAuthenticated) {
    return (
      <div className="app-container">
        <div className="glass-panel" style={{maxWidth: '400px', margin: '2rem auto', padding: '2rem'}}>
          <div style={{textAlign: 'center', marginBottom: '2rem'}}>
            <img src="/logo.png" alt="Hosen Railway Club Logo" style={{height: '60px', marginBottom: '1rem'}} />
            <h2 style={{fontSize: '1.2rem', marginBottom: '0.5rem'}}>管理者ダッシュボード</h2>
            <p style={{fontSize: '0.85rem', color: 'var(--text-muted)'}}>アクセスには管理者パスワードが必要です。</p>
          </div>
          <form onSubmit={handlePasswordSubmit}>
            <input 
              type="password" 
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder="パスワードを入力"
              style={{width: '100%', padding: '0.8rem', borderRadius: '4px', border: '1px solid var(--border-color)', marginBottom: '1rem', background: 'rgba(0,0,0,0.3)', color: 'var(--text-main)'}}
            />
            {passwordError && <div style={{color: 'var(--danger-color)', marginBottom: '1rem', fontSize: '0.9rem'}}>{passwordError}</div>}
            <button type="submit" className="btn btn-primary" style={{width: '100%'}}>ログイン</button>
          </form>
          <div style={{marginTop: '1.5rem', textAlign: 'center'}}>
            <Link to="/" style={{color: 'var(--text-muted)', fontSize: '0.9rem'}}>生徒用画面へ戻る</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <div className="glass-panel">
        <div className="header">
          <div className="title-area">
            <img src="/logo.png" alt="Hosen Railway Club Logo" className="club-logo" />
            <h1>📋 管理者ダッシュボード</h1>
          </div>
          <Link to="/" className="btn btn-outline" style={{textDecoration: 'none'}}>ホームへ戻る</Link>
        </div>

        <div style={{display: 'flex', gap: '1rem', marginBottom: '2rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem', flexWrap: 'wrap'}}>
          <button 
            className={`btn ${activeTab === 'attendance' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('attendance')}
            style={{flex: 1, minWidth: '150px'}}
          >
            出欠表（カレンダー）
          </button>
          <button 
            className={`btn ${activeTab === 'polls' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('polls')}
            style={{flex: 1, minWidth: '150px'}}
          >
            日程投票（鬼ごっこ等）
          </button>
        </div>

        {activeTab === 'attendance' && (
          loading ? (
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
                    <h2 style={{borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem', marginBottom: '1rem', fontSize: '1.2rem'}}>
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
                      <div style={{overflowX: 'auto'}}>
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
                      </div>
                    ) : (
                      <p style={{color: 'var(--text-muted)'}}>まだ回答がありません。</p>
                    )}
                  </div>
                );
              })}
            </div>
          )
        )}

        {activeTab === 'polls' && (
          <div>
            <div style={{background: 'var(--panel-bg)', padding: '1.5rem', borderRadius: '8px', marginBottom: '2rem', border: '1px solid var(--border-color)'}}>
              <h3 style={{marginBottom: '1rem'}}>📅 新規投票の作成</h3>
              <form onSubmit={handleCreatePoll}>
                <div style={{marginBottom: '1rem'}}>
                  <label style={{display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem', color: 'var(--text-muted)'}}>投票タイトル</label>
                  <input 
                    type="text" 
                    value={newPollTitle}
                    onChange={(e) => setNewPollTitle(e.target.value)}
                    placeholder="例: 第1回 鬼ごっこ開催日"
                    style={{width: '100%', padding: '0.8rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.3)', color: 'var(--text-main)'}}
                    required
                  />
                </div>
                <div style={{marginBottom: '1.5rem'}}>
                  <label style={{display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem', color: 'var(--text-muted)'}}>カレンダーから候補日を選択</label>
                  {renderAdminCalendar()}
                  {newPollCandidates.length > 0 && (
                    <div style={{marginTop: '0.5rem', fontSize: '0.9rem', color: 'var(--primary-color)'}}>
                      選択中: {newPollCandidates.join(', ')}
                    </div>
                  )}
                </div>
                <button type="submit" className="btn btn-primary">投票を作成する</button>
              </form>
            </div>

            <h3 style={{marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem'}}>📝 投票結果一覧</h3>
            {polls.length === 0 && <p style={{color: 'var(--text-muted)'}}>作成された投票はありません。</p>}
            
            {polls.map(poll => {
              const votes = pollVotes[poll.id] || [];
              return (
                <div key={poll.id} style={{marginBottom: '3rem'}}>
                  <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem'}}>
                    <h4 style={{fontSize: '1.2rem'}}>
                      {poll.title} 
                      <span className={`status-badge ${poll.isActive ? 'status-attend' : 'status-absent'}`} style={{marginLeft: '1rem'}}>
                        {poll.isActive ? '募集中' : '終了'}
                      </span>
                    </h4>
                    <button 
                      onClick={() => handleTogglePollStatus(poll.id, poll.isActive)}
                      className="btn btn-outline"
                      style={{fontSize: '0.8rem', padding: '0.4rem 0.8rem'}}
                    >
                      {poll.isActive ? '募集を終了する' : '募集を再開する'}
                    </button>
                  </div>

                  {votes.length > 0 ? (
                    <div style={{overflowX: 'auto'}}>
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>生徒名</th>
                            {poll.candidates.map((date, i) => <th key={i} style={{textAlign: 'center'}}>{date}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {votes.map((voteDoc, i) => (
                            <tr key={i}>
                              <td>{voteDoc.userName}</td>
                              {poll.candidates.map((date, j) => {
                                const answer = voteDoc.votes[date] || '-';
                                let color = 'var(--text-main)';
                                if (answer === '〇') color = 'var(--success-color)';
                                if (answer === '×') color = 'var(--danger-color)';
                                if (answer === '△') color = '#f59e0b'; // amber color for triangle
                                return (
                                  <td key={j} style={{textAlign: 'center', color, fontWeight: 'bold'}}>
                                    {answer}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                          {/* 合計行 */}
                          <tr style={{background: 'rgba(255,255,255,0.05)', fontWeight: 'bold'}}>
                            <td style={{textAlign: 'right'}}>【〇の合計】</td>
                            {poll.candidates.map((date, j) => {
                              const oCount = votes.filter(v => v.votes[date] === '〇').length;
                              return <td key={j} style={{textAlign: 'center', color: 'var(--success-color)'}}>{oCount}人</td>;
                            })}
                          </tr>
                        </tbody>
                      </table>
                    </div>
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
