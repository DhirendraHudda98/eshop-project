const errorHandler = (err, req, res, next) => {
  console.error(`[PaymentService] Error: ${err.message}`);
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || 'Internal server error',
  });
};

module.exports = errorHandler;
