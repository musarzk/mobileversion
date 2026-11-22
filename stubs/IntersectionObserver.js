// Stub implementation for IntersectionObserver required by React Native during production builds
class IntersectionObserver {
  constructor(callback, _options) {
    this.callback = callback;
  }
  observe(_target) {}
  unobserve(_target) {}
  disconnect() {}
}
module.exports = IntersectionObserver;
module.exports.default = IntersectionObserver;
