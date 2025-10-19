import React, { useState } from 'react';
import './App.css';

const Register = ({ onRegisterSuccess, onSwitchToLogin }) => {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const validateForm = () => {
    if (!username.trim()) {
      setError('请输入用户名');
      return false;
    }
    
    if (!displayName.trim()) {
      setError('请输入显示名称');
      return false;
    }
    
    if (!password) {
      setError('请输入密码');
      return false;
    }
    
    if (password !== confirmPassword) {
      setError('两次输入的密码不一致');
      return false;
    }
    
    return true;
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }
    
    setLoading(true);
    setError('');
    
    try {
      const response = await fetch('http://localhost:3001/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username,
          displayName,
          password,
        }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        // 注册成功，但不自动登录
        onRegisterSuccess();
      } else {
        setError(data.message || '注册失败');
      }
    } catch (err) {
      setError('网络错误，请稍后重试');
      console.error('注册错误:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="register-container">
      <div className="register-form">
        <div className="register-header">
          <h1>注册 iChat</h1>
          <p>创建您的账户，开始聊天之旅</p>
        </div>
        
        {error && (
          <div className="register-error">
            <span className="error-icon">⚠️</span>
            {error}
          </div>
        )}
        
        <form onSubmit={handleRegister} className="form-fields">
          <div className="input-group">
            <label className="input-label">用户名</label>
            <input
              type="text"
              placeholder="请输入登录用户名"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="weui-input"
            />
          </div>
          
          <div className="input-group">
            <label className="input-label">显示名称</label>
            <input
              type="text"
              placeholder="请输入对外显示名称"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="weui-input"
            />
          </div>
          
          <div className="input-group">
            <label className="input-label">密码</label>
            <input
              type="password"
              placeholder="请输入密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="weui-input"
            />
          </div>
          
          <div className="input-group">
            <label className="input-label">确认密码</label>
            <input
              type="password"
              placeholder="请再次输入密码"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="weui-input"
            />
          </div>
          
          <button
            type="submit"
            disabled={loading}
            className={`register-btn ${loading ? 'btn-loading' : ''}`}
          >
            {loading ? (
              <>
                <span className="btn-spinner"></span>
                注册中...
              </>
            ) : (
              '注册'
            )}
          </button>
        </form>
        
        <div className="register-footer">
          <p className="switch-text">
            已有账号？
            <button 
              onClick={onSwitchToLogin}
              className="link-btn"
            >
              立即登录
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Register;