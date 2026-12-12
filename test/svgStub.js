const React = require('react');
const el = (tag) => ({ children, ...p }) => React.createElement(tag, {}, children);
module.exports = { __esModule: true, default: el('svg'), Path: el('path'), Rect: el('rect') };
