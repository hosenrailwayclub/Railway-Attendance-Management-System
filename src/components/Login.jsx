import React, { useState } from 'react';
import { auth, provider, signInWithPopup } from '../firebase';

function Login() {
  const [error, setError] = useState('');

  const handleLogin = async () => {
    try {
      if (!auth) {
        throw new Error("Firebaseが設定されていません。環境変数をご確認ください。");
      }
      await signInWithPopup(auth, provider);
    } catch (err) {
      console.error(err);
      setError(err.message);
    }
  };

  return (
    <div className="login-container">
      <div className="glass-panel login-box">
        <img src="/logo.png" alt="Hosen Railway Club Logo" className="club-logo" style={{height: '80px', marginBottom: '1rem'}} />
        <h1>鐵道部 出欠管理</h1>
        <p>学校のGoogleアカウントでログインしてください</p>
        {error && <div style={{color: '#f87171', marginBottom: '1rem'}}>{error}</div>}
        <button className="btn btn-primary" onClick={handleLogin} style={{width: '100%'}}>
          Googleでログイン
        </button>
      </div>
    </div>
  );
}

export default Login;
