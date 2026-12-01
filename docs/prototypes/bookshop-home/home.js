const placeButton = document.querySelector('#open-place');
const placeDetail = document.querySelector('#place-detail');

placeButton.addEventListener('click', () => {
    placeDetail.showModal();
});
