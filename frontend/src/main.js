import './style.css';
import { GetTransfers } from '../wailsjs/go/main/App'

const buildBtn = document.getElementById("start-build")
const addressInput = document.getElementById("input-address")

buildBtn.addEventListener('click', () => {
    const address = addressInput.value;
    const list = document.getElementById('transfers');

    GetTransfers(address).then((transfers) => {
        document.querySelector('p').textContent = `Адрес: ${address}`;
        list.innerHTML = '';

        transfers.forEach((t, i) => {
            const li = document.createElement('li');
            const sol = (t.Amount / 1_000_000_000).toFixed(4);
            li.textContent = `Перевод ${i + 1}: ${t.From} -> ${t.To}: ${sol} SOL`;
            list.appendChild(li);
        });
    }).catch((err) => {
        document.querySelector('p').textContent = `Ошибка: ${err}`;
    });
});