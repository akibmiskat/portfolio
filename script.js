window.addEventListener("scroll", function(){
    const nav = document.querySelector("nav");

    if(window.scrollY > 50){
        nav.style.boxShadow = "0 5px 15px rgba(0,0,0,0.3)";
    }else{
        nav.style.boxShadow = "none";
    }
});