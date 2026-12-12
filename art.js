export function samples() {
 return Promise.all([
  fetch('./examples/calico-bright.bds?v=3').then(response => response.json()),
  fetch('./examples/columbina-simplified.bds?v=3').then(response => response.json())
 ]);
}
