const wall = `
varying vec2 wallPoint;
void main() {
  vec2 p = wallPoint;
  vec3 light = vec3(.004,.006,.011) + vec3(.016,.027,.044) * exp(-dot(p,p)*.36);
  float x = abs(p.x);
  float strip = max(0., x - 1.05);
  float d = length(vec2(max(0.,1.26-x), p.y-.13));
  light += vec3(.025,.059,.095) * exp(-d*7. - strip*.76);
  light += vec3(.13,.18,.26) * (1.-smoothstep(.003,.012,d)) * exp(-strip*.67);
  float seam = abs(fract(p.x/1.53)-.5);
  light *= .52 + .48*smoothstep(.002,.008,seam);
  light *= .4 + .6*smoothstep(-.7,-.1,p.y);
  gl_FragColor = vec4(light,1.);
  #include <colorspace_fragment>
}`;

export function Wall({ solo }: { solo: boolean }) {
  return (
    <mesh position={[0, solo ? 1.15 : 1.54, -1.65]}>
      <planeGeometry args={[20, 10]} />
      <shaderMaterial
        vertexShader={`varying vec2 wallPoint;
          void main(){
            wallPoint = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          }`}
        fragmentShader={wall}
      />
    </mesh>
  );
}
