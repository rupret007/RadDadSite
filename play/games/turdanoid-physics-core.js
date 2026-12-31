/* Shared ball contact geometry for the campaign and Game Night. */
(function attachTurdanoidPhysics(root) {
  'use strict';

  function paddleVelocity(ball, paddle, english = 1.12) {
    const relative = (ball.x - paddle.x) / (paddle.w / 2);
    const angle = -Math.PI / 2 + Math.max(-1, Math.min(1, relative)) * english;
    const speed = Math.hypot(ball.vx, ball.vy);
    return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
  }

  function brickContact(ball, brick) {
    if (ball.x + ball.r <= brick.x || ball.x - ball.r >= brick.x + brick.w ||
        ball.y + ball.r <= brick.y || ball.y - ball.r >= brick.y + brick.h) { return null; }
    const dx = ball.x - (brick.x + brick.w / 2), dy = ball.y - (brick.y + brick.h / 2);
    return { dx, dy, px: brick.w / 2 + ball.r - Math.abs(dx), py: brick.h / 2 + ball.r - Math.abs(dy) };
  }

  // Called for an overlap. Only a face crossed on this step is a new hit.
  function bounceOffBrick(ball, brick, fromX, fromY) {
    const faceX = ball.vx > 0 ? brick.x - ball.r : brick.x + brick.w + ball.r;
    const faceY = ball.vy > 0 ? brick.y - ball.r : brick.y + brick.h + ball.r;
    const crossedX = ball.vx > 0 ? fromX <= faceX && ball.x > faceX
                                 : ball.vx < 0 && fromX >= faceX && ball.x < faceX;
    const crossedY = ball.vy > 0 ? fromY <= faceY && ball.y > faceY
                                 : ball.vy < 0 && fromY >= faceY && ball.y < faceY;
    if (!crossedX && !crossedY) { return false; }

    // At a corner, the later crossing is when both axes first overlap.
    if (crossedX && (!crossedY ||
        (faceX - fromX) / (ball.x - fromX) > (faceY - fromY) / (ball.y - fromY))) {
      ball.x = faceX;
      ball.vx = -ball.vx;
    } else {
      ball.y = faceY;
      ball.vy = -ball.vy;
    }
    return true;
  }

  root.TurdanoidPhysics = { paddleVelocity, brickContact, bounceOffBrick };
})(typeof globalThis !== 'undefined' ? globalThis : this);
