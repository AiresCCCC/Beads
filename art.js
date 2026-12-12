export function samples() {
 return Promise.all([
  fetch('./examples/calico-bright.bds').then(response => response.json()),
  fetch('./examples/columbina-simplified.bds').then(response => response.json())
 ]);
}
