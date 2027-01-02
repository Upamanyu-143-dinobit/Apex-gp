# Motion blur fix (AA RealX)
Cause: Babylon's screen-space MotionBlurPostProcess (isObjectBased = false) derives blur from camera movement and treats
every pixel as static world, so the car was smeared. The chase camera also wobbled its aim point, rotating the view.
Fix: js/rendering/speedBlur.js blurs only by smoothed camera travel (12 to 80 m/s ramp, 1/90 s shutter, capped at 3% of
the screen), assumes flat ground or 80 m scenery, and masks out cars with a half-resolution pass. The aim wobble is removed
(affects both engines); the slight camera height shake remains.
Performance, software rendering, one sample each: 2.25 fps before, 1.75 fps after. Not representative of a real GPU.
Not tested: rivals or safety car on screen, hilly or uneven track, camera cut frame by frame, real GPU.
