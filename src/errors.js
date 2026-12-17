// Creates an Error with an HTTP status so the error handler can respond correctly.
function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

module.exports = { httpError };
