import { skinMatrices } from './animation.js';
import { inverseMesh, multiply } from './math.js';
import { vertex, fragment } from './shaders.js';

export function linkProgram(gl) {
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, vertex);
  attach(gl.FRAGMENT_SHADER, fragment);
  gl.linkProgram(program);
  return program;
}

function geometry(gl, parts) {
  const buffers = new Map();
  function bind(target, data) {
    if (!buffers.has(data)) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(target, buffer);
      gl.bufferData(target, data, gl.STATIC_DRAW);
      buffers.set(data, buffer);
    } else gl.bindBuffer(target, buffers.get(data));
  }

  return parts.map(({ world, attributes, indices, material }) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    bind(gl.ELEMENT_ARRAY_BUFFER, indices.data);
    attributes.forEach(({ data, size, componentType, normalized, stride, byteOffset }, i) => {
      bind(gl.ARRAY_BUFFER, data);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, componentType, normalized, stride, byteOffset);
    });
    return { array, world, material, count: indices.count, offset: indices.byteOffset };
  });
}

export function createDraw(gl, program, gun, camera, intensity) {
  const parts = geometry(gl, gun.parts);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(program)?.map(shader => gl.getShaderInfoLog(shader));
    throw new Error('Shader error ' + gl.getProgramInfoLog(program) + logs);
  }
  gl.useProgram(program);
  const uniform = name => gl.getUniformLocation(program, name);
  const projection = uniform('projection');
  const modelView = uniform('modelView');
  const toMesh = uniform('toMesh');
  const matrix = new Float32Array(16);
  const transform = uniform('transform');
  const factor = uniform('factor');
  const blend = uniform('blend');
  gl.uniformMatrix4fv(uniform('view'), false, new Float32Array(camera.view));
  gl.uniform1f(uniform('intensity'), intensity);
  const maps = ['paint', 'detail', 'orm', 'studio', 'brdf', 'surfaceMap'];
  maps.forEach((name, i) => gl.uniform1i(uniform(name), i));
  // Only roughness needs anisotropy. Occlusion and metalness share its texture.
  const smooth = gl.createSampler();
  gl.samplerParameteri(smooth, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.bindSampler(5, smooth);

  const { nodes, joints, palette, textures } = gun;
  const skin = { nodes, joints };
  const buffer = gl.createBuffer();
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buffer);
  gl.bufferData(gl.UNIFORM_BUFFER, 16384, gl.DYNAMIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.CULL_FACE);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return () => {
    camera.update();
    skinMatrices(skin, camera.model);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, palette);
    gl.uniformMatrix4fv(projection, false, camera.projection);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let mesh;
    for (const { array, world, material, count, offset } of parts) {
      if (mesh !== world) {
        mesh = world;
        inverseMesh(matrix, world);
        gl.uniformMatrix4fv(toMesh, false, matrix);
        multiply(matrix, camera.view, world);
        gl.uniformMatrix4fv(modelView, false, matrix);
      }
      gl.bindVertexArray(array);
      gl.uniform4fv(transform, material.uv);
      gl.uniform4fv(factor, material.factor);
      gl.uniform1i(blend, material.blend);
      if (material.blend) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
      }
      for (let i = 0; i < 3; i++) {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, textures[material.maps[i]]);
      }
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, textures[material.maps[2]]);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, offset);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  };
}
