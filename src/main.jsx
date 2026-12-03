import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Admin from './Admin.jsx';
import Privacy from './Privacy.jsx';
import './styles.css';

const Page = window.location.pathname === '/admin' ? Admin : window.location.pathname === '/privacy' ? Privacy : App;
createRoot(document.getElementById('root')).render(<Page />);
