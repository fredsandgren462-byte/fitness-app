// Fixed process time zone so nothing accidentally depends on the machine running the tests.
// Domain code never reads the process time zone; tests that need zones pass them explicitly.
module.exports = async () => {
  process.env.TZ = 'UTC';
};
