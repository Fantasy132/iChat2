import React, { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';
import Login from './Login';
import Register from './Register';
import './App.css';

let socket;

function App() {
  const [currentUser, setCurrentUser] = useState(null); // 存储当前用户信息
  const [token, setToken] = useState(null); // 存储JWT token
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [activeTab, setActiveTab] = useState('login'); // 'login' or 'register'
  const messagesEndRef = useRef(null);
  const [friends, setFriends] = useState([]); // 好友列表
  const [friendRequests, setFriendRequests] = useState([]); // 好友请求
  const [activeChat, setActiveChat] = useState({type: 'public', id: null}); // 当前聊天对象
  const [privateChats, setPrivateChats] = useState({}); // 私聊消息记录
  const [showAddFriendModal, setShowAddFriendModal] = useState(false); // 添加好友模态框
  const [searchTerm, setSearchTerm] = useState(''); // 搜索关键词
  const [searchResults, setSearchResults] = useState([]); // 搜索结果
  const [users, setUsers] = useState([]); // 所有用户列表
  const [notification, setNotification] = useState(''); // 通知消息
  const [chatParticipants, setChatParticipants] = useState([]); // 私聊参与者列表
  const [lastMessageTimes, setLastMessageTimes] = useState({}); // 记录每个聊天的最后消息时间
  const [showFriendsList, setShowFriendsList] = useState(false); // 显示好友列表
  const [sentFriendRequests, setSentFriendRequests] = useState([]); // 已发送的好友请求

  // 页面加载时检查本地存储的token
  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    
    if (savedToken && savedUser) {
      setToken(savedToken);
      setCurrentUser(JSON.parse(savedUser));
      setActiveTab('chat');
    }
  }, []);

  useEffect(() => {
    if (token && currentUser) {
      // 连接到后端服务器
      socket = io('http://localhost:3001', {
        auth: {
          token: token
        }
      });
      
      socket.on('receive_message', (data) => {
        // 处理公共聊天消息
        if (!data.receiver_id) {
          setMessages((prevMessages) => [...prevMessages, data]);
        } else {
          // 处理私聊消息
          const chatId = data.sender.id === currentUser.id ? data.receiver_id : data.sender.id;
          
          setPrivateChats(prev => {
            const updated = {...prev};
            if (!updated[chatId]) {
              updated[chatId] = [];
            }
            updated[chatId].push(data);
            return updated;
          });
          
          // 更新最后消息时间
          setLastMessageTimes(prev => ({
            ...prev,
            [chatId]: new Date(data.timestamp).getTime()
          }));
          
          // 添加私聊参与者到列表中
          addChatParticipant(data.sender);
          if (data.receiver_id === currentUser.id) {
            // 如果当前用户是接收者，确保发送者在参与者列表中
            addChatParticipant(data.sender);
          }
        }
      });

      socket.on('user_status_changed', (data) => {
        // 更新用户状态
        console.log('用户状态变化:', data);
      });

      // 监听连接错误，检测token过期
      socket.on('connect_error', (error) => {
        console.log('连接错误:', error);
        // 检查是否是认证错误（token过期）
        if (error.message.includes('Unauthorized') || error.message.includes('Token')) {
          handleTokenExpired();
        }
      });

      // 请求历史消息
      fetchChatHistory();
      // 获取用户列表
      fetchUsers();
      // 获取好友列表
      fetchFriends();
      // 获取好友请求
      fetchFriendRequests();
      // 获取已发送的好友请求
      fetchSentFriendRequests();
      // 获取私聊会话列表
      fetchPrivateChatSessions();
      
      // 清理函数
      return () => {
        socket.disconnect();
      };
    }
  }, [token, currentUser]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, privateChats, activeChat]);

  // 添加私聊参与者到列表
  const addChatParticipant = (user) => {
    if (!chatParticipants.find(participant => participant.id === user.id) && user.id !== currentUser.id) {
      setChatParticipants(prev => [...prev, user]);
    }
  };

  // 处理token过期的情况
  const handleTokenExpired = () => {
    // 清除用户状态
    setCurrentUser(null);
    setToken(null);
    setMessages([]);
    setFriends([]);
    setPrivateChats({});
    setFriendRequests([]);
    setChatParticipants([]);
    setLastMessageTimes({});
    
    // 清除本地存储
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    
    // 断开socket连接
    if (socket) {
      socket.disconnect();
    }
    
    // 切换到登录页面
    setActiveTab('login');
    
    // 显示通知
    setNotification('登录已过期，请重新登录');
    setTimeout(() => setNotification(''), 3000);
  };

  const fetchChatHistory = async () => {
    try {
      // 获取公共聊天室历史消息
      const response = await fetch(`http://localhost:3001/api/messages/history/null`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.ok) {
        const history = await response.json();
        setMessages(history);
      } else if (response.status === 401) {
        // Token过期
        handleTokenExpired();
      }
    } catch (error) {
      console.error('获取聊天历史失败:', error);
      // 检查是否是认证错误
      if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
        handleTokenExpired();
      }
    }
  };

  // 获取私聊历史记录
  const fetchPrivateChatHistory = async (userId) => {
    try {
      const response = await fetch(`http://localhost:3001/api/messages/history/${userId}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.ok) {
        const history = await response.json();
        return history;
      } else if (response.status === 401) {
        // Token过期
        handleTokenExpired();
      }
    } catch (error) {
      console.error('获取私聊历史失败:', error);
      // 检查是否是认证错误
      if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
        handleTokenExpired();
      }
    }
    return [];
  };

  // 获取私聊会话列表（与用户有过私聊的所有用户）
  const fetchPrivateChatSessions = async () => {
    try {
      const response = await fetch(`http://localhost:3001/api/messages/sessions`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.ok) {
        const sessions = await response.json();
        
        // 添加每个会话对象到chatParticipants
        sessions.forEach(session => {
          addChatParticipant(session);
        });
        
        // 为每个会话获取最后消息时间
        const times = {};
        for (const session of sessions) {
          const history = await fetchPrivateChatHistory(session.id);
          if (history.length > 0) {
            const lastMessage = history[history.length - 1];
            times[session.id] = new Date(lastMessage.timestamp).getTime();
          }
        }
        setLastMessageTimes(times);
      } else if (response.status === 401) {
        // Token过期
        handleTokenExpired();
      }
    } catch (error) {
      console.error('获取私聊会话列表失败:', error);
      // 检查是否是认证错误
      if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
        handleTokenExpired();
      }
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await fetch(`http://localhost:3001/api/users`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.ok) {
        const userList = await response.json();
        setUsers(userList);
      } else if (response.status === 401) {
        // Token过期
        handleTokenExpired();
      }
    } catch (error) {
      console.error('获取用户列表失败:', error);
      // 检查是否是认证错误
      if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
        handleTokenExpired();
      }
    }
  };

  const fetchFriends = async () => {
    try {
      const response = await fetch(`http://localhost:3001/api/friends`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.ok) {
        const friendList = await response.json();
        setFriends(friendList);
      } else if (response.status === 401) {
        // Token过期
        handleTokenExpired();
      } else {
        const errorData = await response.json();
        console.error('获取好友列表失败:', errorData);
        setNotification('获取好友列表失败: ' + (errorData.message || '未知错误'));
        setTimeout(() => setNotification(''), 3000);
      }
    } catch (error) {
      console.error('获取好友列表失败:', error);
      // 检查是否是认证错误
      if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
        handleTokenExpired();
        return;
      }
      setNotification('获取好友列表失败: ' + error.message);
      setTimeout(() => setNotification(''), 3000);
    }
  };

  const fetchFriendRequests = async () => {
    try {
      const response = await fetch(`http://localhost:3001/api/friends/requests`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.ok) {
        const requests = await response.json();
        setFriendRequests(requests);
      } else if (response.status === 401) {
        // Token过期
        handleTokenExpired();
      }
    } catch (error) {
      console.error('获取好友请求失败:', error);
      // 检查是否是认证错误
      if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
        handleTokenExpired();
      }
    }
  };

  // 获取已发送的好友请求
  const fetchSentFriendRequests = async () => {
    try {
      const response = await fetch(`http://localhost:3001/api/friends/sent-requests`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.ok) {
        const requests = await response.json();
        setSentFriendRequests(requests);
      } else if (response.status === 401) {
        // Token过期
        handleTokenExpired();
      }
    } catch (error) {
      console.error('获取已发送好友请求失败:', error);
      // 检查是否是认证错误
      if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
        handleTokenExpired();
      }
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handleLoginSuccess = (newToken, userData) => {
    setToken(newToken);
    setCurrentUser(userData);
    setActiveTab('chat');
    
    // 保存到本地存储
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(userData));
  };

  const handleRegisterSuccess = () => {
    // 注册成功后切换到登录页面
    setActiveTab('login');
    setNotification('注册成功，请登录');
    setTimeout(() => setNotification(''), 3000);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setToken(null);
    setMessages([]);
    setFriends([]);
    setPrivateChats({});
    setFriendRequests([]);
    setChatParticipants([]);
    setLastMessageTimes({});
    setSentFriendRequests([]);
    
    // 清除本地存储
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    
    // 断开socket连接
    if (socket) {
      socket.disconnect();
    }
    
    setActiveTab('login');
  };

  const sendMessage = async () => {
    if (message.trim() && socket) {
      const messageData = {
        content: message,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        receiver_id: activeChat.type === 'private' ? activeChat.id : null
      };
      
      socket.emit('send_message', messageData);
      setMessage('');
      
      // 如果是私聊，确保对方在参与者列表中
      if (activeChat.type === 'private') {
        const friend = friends.find(f => f.id === activeChat.id) || 
                      users.find(u => u.id === activeChat.id) ||
                      chatParticipants.find(p => p.id === activeChat.id);
        if (friend) {
          addChatParticipant(friend);
        }
        
        // 更新最后消息时间
        setLastMessageTimes(prev => ({
          ...prev,
          [activeChat.id]: new Date().getTime()
        }));
      }
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const sendFriendRequest = async (userId) => {
    try {
      const response = await fetch(`http://localhost:3001/api/friends/requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          targetUserId: userId
        })
      });
      
      if (response.ok) {
        setNotification('好友请求已发送');
        // 重新获取搜索结果以更新按钮状态
        searchUsers();
        // 更新已发送的好友请求列表
        fetchSentFriendRequests();
      } else if (response.status === 401) {
        // Token过期
        handleTokenExpired();
        return;
      }
      
      const data = await response.json();
      
      if (!response.ok) {
        setNotification(data.message || '发送好友请求失败');
      }
      
      setTimeout(() => setNotification(''), 3000);
    } catch (error) {
      console.error('发送好友请求失败:', error);
      // 检查是否是认证错误
      if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
        handleTokenExpired();
        return;
      }
      setNotification('发送好友请求失败');
      setTimeout(() => setNotification(''), 3000);
    }
  };

  const acceptFriendRequest = async (requestId) => {
    try {
      const response = await fetch(`http://localhost:3001/api/friends/requests/${requestId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          status: 'accepted'
        })
      });
      
      if (response.ok) {
        setNotification('已接受好友请求');
        // 重新获取好友列表和好友请求
        fetchFriends();
        fetchFriendRequests();
        // 更新已发送的好友请求
        fetchSentFriendRequests();
      } else if (response.status === 401) {
        // Token过期
        handleTokenExpired();
        return;
      }
      
      const data = await response.json();
      
      if (!response.ok) {
        setNotification(data.message || '接受好友请求失败');
      }
      
      setTimeout(() => setNotification(''), 3000);
    } catch (error) {
      console.error('接受好友请求失败:', error);
      // 检查是否是认证错误
      if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
        handleTokenExpired();
        return;
      }
      setNotification('接受好友请求失败');
      setTimeout(() => setNotification(''), 3000);
    }
  };

  const rejectFriendRequest = async (requestId) => {
    try {
      const response = await fetch(`http://localhost:3001/api/friends/requests/${requestId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          status: 'rejected'
        })
      });
      
      if (response.ok) {
        setNotification('已拒绝好友请求');
        // 重新获取好友请求
        fetchFriendRequests();
        // 更新已发送的好友请求
        fetchSentFriendRequests();
      } else if (response.status === 401) {
        // Token过期
        handleTokenExpired();
        return;
      }
      
      const data = await response.json();
      
      if (!response.ok) {
        setNotification(data.message || '拒绝好友请求失败');
      }
      
      setTimeout(() => setNotification(''), 3000);
    } catch (error) {
      console.error('拒绝好友请求失败:', error);
      // 检查是否是认证错误
      if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
        handleTokenExpired();
        return;
      }
      setNotification('拒绝好友请求失败');
      setTimeout(() => setNotification(''), 3000);
    }
  };

  const searchUsers = async () => {
    if (searchTerm.trim()) {
      try {
        const response = await fetch(`http://localhost:3001/api/users?search=${encodeURIComponent(searchTerm)}`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        
        if (response.ok) {
          const results = await response.json();
          setSearchResults(results);
        } else if (response.status === 401) {
          // Token过期
          handleTokenExpired();
        }
      } catch (error) {
        console.error('搜索用户失败:', error);
        // 检查是否是认证错误
        if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
          handleTokenExpired();
        }
      }
    } else {
      setSearchResults([]);
    }
  };

  const startPrivateChat = async (userId) => {
    // 切换到私聊
    setActiveChat({type: 'private', id: userId});
    
    // 如果还没有加载过这个用户的聊天记录，则加载
    if (!privateChats[userId] || privateChats[userId].length === 0) {
      const history = await fetchPrivateChatHistory(userId);
      setPrivateChats(prev => ({
        ...prev,
        [userId]: history
      }));
      
      // 如果有历史消息，更新最后消息时间
      if (history.length > 0) {
        const lastMessage = history[history.length - 1];
        setLastMessageTimes(prev => ({
          ...prev,
          [userId]: new Date(lastMessage.timestamp).getTime()
        }));
      }
    }
    
    setShowAddFriendModal(false);
    setShowFriendsList(false);
    setSearchTerm('');
    setSearchResults([]);
  };

  const getDisplayName = (user) => {
    if (!user) return '';
    return user.display_name || user.username || '';
  };

  const getUserInitial = (name) => {
    if (!name) return '?';
    return name.charAt(0).toUpperCase();
  };

  const getCurrentChatMessages = () => {
    if (activeChat.type === 'public') {
      return messages;
    } else {
      return privateChats[activeChat.id] || [];
    }
  };

  // 获取私聊对象的信息
  const getChatPartner = (chatId) => {
    // 先从好友列表中查找
    let partner = friends.find(f => f.id === chatId);
    // 如果找不到，从用户列表中查找
    if (!partner) {
      partner = users.find(u => u.id === chatId);
    }
    // 如果还找不到，从私聊参与者列表中查找
    if (!partner) {
      partner = chatParticipants.find(p => p.id === chatId);
    }
    return partner;
  };

  // 按最后消息时间排序聊天对象
  const getSortedChatObjects = () => {
    // 合并所有聊天对象（私聊参与者和好友）
    const allChatObjects = [...chatParticipants];
    
    // 添加好友列表中不在chatParticipants中的好友
    friends.forEach(friend => {
      if (!chatParticipants.find(participant => participant.id === friend.id)) {
        allChatObjects.push(friend);
      }
    });
    
    // 按最后消息时间排序
    return allChatObjects.sort((a, b) => {
      const timeA = lastMessageTimes[a.id] || 0;
      const timeB = lastMessageTimes[b.id] || 0;
      return timeB - timeA; // 降序排列，最新的在前面
    });
  };

  // 删除好友
  const removeFriend = async (friendId) => {
    try {
      const response = await fetch(`http://localhost:3001/api/friends/${friendId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.ok) {
        setNotification('好友删除成功');
        // 重新获取好友列表
        fetchFriends();
      } else if (response.status === 401) {
        // Token过期
        handleTokenExpired();
        return;
      } else {
        const data = await response.json();
        setNotification(data.message || '删除好友失败');
      }
      
      setTimeout(() => setNotification(''), 3000);
    } catch (error) {
      console.error('删除好友失败:', error);
      // 检查是否是认证错误
      if (error.message && (error.message.includes('Unauthorized') || error.message.includes('Token'))) {
        handleTokenExpired();
        return;
      }
      setNotification('删除好友失败');
      setTimeout(() => setNotification(''), 3000);
    }
  };

  // 检查用户是否是好友
  const isFriend = (userId) => {
    return friends.some(friend => friend.id === userId);
  };

  // 检查是否已发送好友请求
  const isFriendRequestSent = (userId) => {
    return sentFriendRequests.some(request => request.receiver_id === userId);
  };

  // 如果用户已登录，显示聊天界面
  if (activeTab === 'chat' && currentUser && token) {
    const sortedChatObjects = getSortedChatObjects();
    
    return (
      <div className="app">
        {/* 通知消息 */}
        {notification && (
          <div className="notification">
            {notification}
          </div>
        )}
        
        <div className="main-container">
          {/* 侧边栏 */}
          <div className="sidebar">
            <div className="sidebar-header">
              <h2>iChat</h2>
              <div className="user-info">
                <div className="avatar">{getUserInitial(getDisplayName(currentUser))}</div>
                <span>{getDisplayName(currentUser)}</span>
              </div>
            </div>
            
            <div className="chat-list">
              <div 
                className={`chat-item ${activeChat.type === 'public' ? 'active' : ''}`}
                onClick={() => {
                  setActiveChat({type: 'public', id: null});
                  setShowFriendsList(false);
                }}
              >
                <div className="chat-avatar">📢</div>
                <div className="chat-info">
                  <div className="chat-name">公共聊天室</div>
                </div>
              </div>
              
              {/* 显示所有聊天对象（按最后消息时间排序） */}
              {sortedChatObjects.map(chatObject => (
                <div 
                  className={`chat-item ${activeChat.type === 'private' && activeChat.id === chatObject.id ? 'active' : ''}`}
                  key={`chat-${chatObject.id}`}
                  onClick={() => {
                    startPrivateChat(chatObject.id);
                    setShowFriendsList(false);
                  }}
                >
                  <div className="chat-avatar">{getUserInitial(getDisplayName(chatObject))}</div>
                  <div className="chat-info">
                    <div className="chat-name">{getDisplayName(chatObject)}</div>
                  </div>
                </div>
              ))}
            </div>
            
            <div className="sidebar-footer">
              <button className="add-friend-btn" onClick={() => {
                setShowAddFriendModal(true);
                setShowFriendsList(false);
              }}>
                添加好友
              </button>
              <button className="friends-list-btn" onClick={() => {
                setShowFriendsList(!showFriendsList);
                setShowAddFriendModal(false);
                // 每次打开好友列表时刷新好友列表
                if (!showFriendsList) {
                  fetchFriends();
                }
              }}>
                {showFriendsList ? '关闭好友列表' : '好友列表'}
              </button>
              <button className="logout-btn" onClick={handleLogout}>
                退出登录
              </button>
            </div>
          </div>
          
          {/* 主聊天区域 */}
          <div className="chat-area">
            <div className="chat-header">
              <h1>
                {activeChat.type === 'public' 
                  ? '公共聊天室' 
                  : getDisplayName(getChatPartner(activeChat.id)) || '私聊'}
              </h1>
            </div>
            
            <div className="messages-container">
              {getCurrentChatMessages().map((msg, index) => (
                <div 
                  key={index} 
                  className={`message ${msg.sender.id === currentUser.id ? 'own-message' : 'other-message'}`}
                >
                  <div className="message-sender">
                    {msg.sender.id !== currentUser.id ? getDisplayName(msg.sender) : '你'} 
                    <span className="message-time">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <div className="message-content">
                    {msg.content}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
            
            <div className="input-container">
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="输入消息，按Enter发送"
                className="message-input"
              />
              <button
                onClick={sendMessage}
                className="send-button"
              >
                发送
              </button>
            </div>
          </div>
          
          {/* 好友列表模态框 */}
          {showFriendsList && (
            <div className="modal-overlay" onClick={() => setShowFriendsList(false)}>
              <div className="modal friends-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h3>好友列表</h3>
                  <button className="close-btn" onClick={() => setShowFriendsList(false)}>×</button>
                </div>
                <div className="modal-body">
                  {friends.length > 0 ? (
                    <div className="friends-list">
                      {friends.map(friend => (
                        <div className="friend-item" key={friend.id}>
                          <div className="friend-info">
                            <div className="avatar">{getUserInitial(getDisplayName(friend))}</div>
                            <div className="friend-name">{getDisplayName(friend)}</div>
                          </div>
                          <div className="friend-actions">
                            <button 
                              className="chat-btn"
                              onClick={() => startPrivateChat(friend.id)}
                            >
                              私聊
                            </button>
                            <button 
                              className="remove-btn"
                              onClick={() => removeFriend(friend.id)}
                            >
                              删除
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="no-friends">暂无好友</div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
        
        {/* 添加好友模态框 */}
        {showAddFriendModal && (
          <div className="modal-overlay" onClick={() => setShowAddFriendModal(false)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>添加好友</h3>
                <button className="close-btn" onClick={() => {
                  setShowAddFriendModal(false);
                  setSearchTerm('');
                  setSearchResults([]);
                }}>×</button>
              </div>
              <div className="modal-body">
                <div className="search-bar">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="搜索用户名或显示名称"
                    className="search-input"
                  />
                  <button onClick={searchUsers} className="search-button">搜索</button>
                </div>
                
                {/* 好友请求部分 */}
                {friendRequests.length > 0 && (
                  <div className="friend-requests">
                    <h4>好友请求</h4>
                    {friendRequests.map(request => (
                      <div className="request-item" key={request.id}>
                        <div className="request-info">
                          <div className="request-avatar">{getUserInitial(getDisplayName(request.sender))}</div>
                          <div className="request-details">
                            <div className="request-name">{getDisplayName(request.sender)}</div>
                            <div className="request-actions">
                              <button 
                                className="accept-btn"
                                onClick={() => acceptFriendRequest(request.id)}
                              >
                                接受
                              </button>
                              <button 
                                className="reject-btn"
                                onClick={() => rejectFriendRequest(request.id)}
                              >
                                拒绝
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                
                <div className="search-results">
                  {searchResults.length > 0 ? (
                    searchResults.map(user => (
                      <div className="user-item" key={user.id}>
                        <div className="user-avatar">{getUserInitial(getDisplayName(user))}</div>
                        <div className="user-info">
                          <div className="user-name">{getDisplayName(user)}</div>
                          <div className="user-status">{user.status === 'online' ? '在线' : '离线'}</div>
                        </div>
                        <div className="user-actions">
                          {isFriend(user.id) ? (
                            <button className="added-btn" disabled>
                              已添加
                            </button>
                          ) : isFriendRequestSent(user.id) ? (
                            <button className="added-btn" disabled>
                              已发送请求
                            </button>
                          ) : (
                            <>
                              <button 
                                className="add-btn"
                                onClick={() => sendFriendRequest(user.id)}
                              >
                                添加
                              </button>
                              <button 
                                className="chat-btn"
                                onClick={() => startPrivateChat(user.id)}
                              >
                                私聊
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="no-results">暂无搜索结果</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 如果用户未登录，显示登录或注册界面
  return (
    <div className="app">
      {/* 通知消息 */}
      {notification && (
        <div className="notification">
          {notification}
        </div>
      )}
      
      {activeTab === 'login' ? (
        <Login 
          onLoginSuccess={(token, userData) => handleLoginSuccess(token, { 
            id: userData.id, 
            username: userData.username, 
            display_name: userData.display_name 
          })} 
          onSwitchToRegister={() => {
            setActiveTab('register');
            setNotification('');
          }}
        />
      ) : (
        <Register 
          onRegisterSuccess={handleRegisterSuccess} 
          onSwitchToLogin={() => {
            setActiveTab('login');
            setNotification('');
          }}
        />
      )}
    </div>
  );
}

export default App;