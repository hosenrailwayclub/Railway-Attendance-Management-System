const API_KEY = "AIzaSyBuiQYNLZsmFUaKskFe-BKqSz3zWVpqors";
const CALENDAR_ID = "hosen.railway.club@gmail.com";
const now = new Date("2026-05-01").toISOString();
const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID)}/events?key=${API_KEY}&timeMin=${now}&singleEvents=true&orderBy=startTime&maxResults=30`;

fetch(url)
  .then(res => res.json())
  .then(data => {
    const list = data.items.map(i => ({ summary: i.summary, date: i.start.date || i.start.dateTime, color: i.colorId || "none" }));
    console.log(JSON.stringify(list, null, 2));
  })
  .catch(err => console.error(err));
