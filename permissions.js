navigator.mediaDevices.getUserMedia({ audio: true })
  .then((stream) => {
    stream.getTracks().forEach(track => track.stop());
    window.close();
  })
  .catch((err) => {
    console.error(err);
  });