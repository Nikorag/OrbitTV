// Gradients are purely visual: render a plain View in unit tests.
const React = require('react');
const { View } = require('react-native');
exports.LinearGradient = ({ children, style }) => React.createElement(View, { style }, children);
