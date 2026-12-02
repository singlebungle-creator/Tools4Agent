module.exports={
	html:(_title, _control, _body) => {
		return `<!DOCTYPE html>
		<html>
		<head>
			<title>Agent - ${_title}</title>
			<meta charset='utf-8'>
			<style>
				.date{
					height:17%;
				}
				.lastMonth {
					background-color:#b6dde6;
					vertical-align:top;
				}
				.thisMonth {
					background-color:#a0d3de;
					vertical-align:top;
				}
				.nextMonth {
					background-color:#b6dde6;
					vertical-align:top;
				}
				
			</style>
		</head>
		<body>
			<h1><a href='/'>Tools4Agent</a></h1>
			<div>
			<ul>
			<li><a href='/notice'>공지사항</a></li>
			<li><a href='/calendar'>달력</a></li>
			<li>도구
			<ul>
				<li><a href='/tools/ticketCalculator'>식권 계산기</a></li>
				<li><a href='/tools/survey'>설문조사</a></li>
				<li><a href='/tools/fileUpload'>파일 업로드</a></li>
				<li><a href='/slimevolley'>슬라임 배구</a></li>
			</ul>
			</li>
			<li>바로가기
			<ul>
			<li><a href='http://www.sgpswc.com/bbs/board.php?bo_table=10_1_1_1&wr_id=257'>식단표</a></li>
			<li><a href='http://www.sgpswc.com/pages.php?p=10_2_1_1'>시간표</a></li>
			<li><a href='https://www.weather.go.kr/w/index.do#dong/5013059000/33.2536797133302/126.51778125884562/%EC%A0%9C%EC%A3%BC%ED%8A%B9%EB%B3%84%EC%9E%90%EC%B9%98%EB%8F%84%20%EC%84%9C%EA%B7%80%ED%8F%AC%EC%8B%9C%20%EC%84%9C%ED%98%B8%EB%8F%99/SCH/%EC%84%9C%EA%B7%80%ED%8F%AC%EC%8B%9C%EB%85%B8%EC%9D%B8%EB%B3%B5%EC%A7%80%EA%B4%80'>일기예보</a></li>구
			</ul>
			</li>
			</ul>
			</div>
			${_control}
			${_body}
		</body>
		</html>
		`;
	},
	ticketCalculator: `
			<script src="/lib/templateFunctions.js"></script>
			<table>
				<tr>
					<th scope='col'>1백</th>
					<td><button onclick="increase(document.getElementById('one_h'))">△</td>
					<th scope='col'>5백</th>
					<td><button onclick="increase(document.getElementById('five_h'))">△</td>
					<th scope='col'>1천</th>
					<td><button onclick="increase(document.getElementById('one_th'))">△</td>
					<th scope='col'>5천</th>
					<td><button onclick="increase(document.getElementById('five_th'))">△</td>
					<th scope='col'>1만</th>
					<td><button onclick="increase(document.getElementById('ten_th'))">△</td>
					<td scope='col' colspan='2'><button onclick='getResult()'>ENTER</button></td>
				</tr>
				<tr>
					<td><input type="text" id='one_h'></td>
					<td><button onclick="decrease(document.getElementById('one_h'))">▽</td>
					<td><input type="text" id='five_h'></td>
					<td><button onclick="decrease(document.getElementById('five_h'))">▽</td>
					<td><input type="text" id='one_th'></td>
					<td><button onclick="decrease(document.getElementById('one_th'))">▽</td>
					<td><input type="text" id='five_th'></td>
					<td><button onclick="decrease(document.getElementById('five_th'))">▽</td>
					<td><input type="text" id='ten_th'></td>
					<td><button onclick="decrease(document.getElementById('ten_th'))">▽</td>
				</tr>

				<tr>
					<th scope='col'>5만</th>
					<td><button onclick="increase(document.getElementById('fifty_th'))">△</td>
					<th scope='col' colspan='2'>총액</th>
					<th scope='col' colspan='2'>거스름돈</th>
					<th scope='col' colsapn='2'>단가</th>
					<th scope='col' colspan='2'>수급자 수</th>
					<td><button onclick="increase(document.getElementById('recipient'))">△</td>
				</tr>
				<tr>
					<td><input type="text" id='fifty_th'></td>
					<td><button onclick="decrease(document.getElementById('fifty_th'))">▽</td>
					<td colspan='2'><input type="text" id="total"></td>
					<td colspan='2'><input type="text" id="remain" value=100000></td>
					<td colspan='2'><input type="text" id="unitPrice" value=3000></td>
					<td><input type="text" id="recipient"></td>
					<td><button onclick="decrease(document.getElementById('recipient'))">▽</td>
				</tr>
				<tr>
					<td colspan='5'><textarea style='width:350px; height:80px;' id='display'></textarea></td>
				</tr>
				<tr>
					<td colspan='5'><input type='text' id='result'></td>
				</tr>
			</table>
			`,

	uploadFile: `
	<form action='/tools/fileUpload/upload' method='POST' enctype="multipart/form-data">
		<p><input type='file' name='file' multiple /></p>
		<p><button type='submit'>업로드</button></p>
	</form>`,
	
	noticeList: (_list) => {
		if (_list===undefined) return undefined;
		else {
			var tmp=`<ul>`;
			_list.forEach(element => {
				tmp+=`<li><a href="/notice/${element}">${element}</a></li>\n`;
			});
			return tmp+=`</ul>`;
		}
	},

	fileList: (_list) => {
		if (_list===undefined) return undefined;
		else {
			var tmp=`<ul>`;
			_list.forEach(element => {
				var ext=element.substring(element.lastIndexOf('.'), element.length).toLowerCase();
				if (ext==='.zip') {
					tmp+=`<li><img src='../data/icons/1761102890828zipicon.png' id='${element}' style="width:200px;"></li>`;
				} else {
					tmp+=`<li><img src='../data/fileUpload/${element}' id='${element}' style="width:200px;"></li>`;
				}

				tmp+=`<label for='${element}'>${element}</label><br>
					<label for '${element}'><a href='/tools/fileUpload/download/${element}'>다운로드</a> <a href='/tools/fileUpload/delete/${element}'>삭제</a></label>`;
			});
			return tmp+=`</ul>`;
		}
	},

	surveyList: (_list) => {
		if (_list===undefined) return undefined;
		else {
			var tmp=`<ul>`;
			_list.forEach(element => {
				tmp+=`<li><a href="/tools/survey/${element}">${element}</a></li>\n`;
			});
			return tmp+=`</ul>`;
		}
	},
	
	surveyTable:(_title,_content) => {
		var tmp=`<h2>${_title}</h2>
			<table>
			`;
		var list=_content.split('/');
		var len=list.length;
		var arr=[];
		list.forEach(qs => {
			arr.push(qs.split('.'));
		});
		tmp+=`<tr>
		<th></th>
		<th>1</th>
		<th>2</th>
		<th>3</th>
		<th>4</th>
		<th>5</th>
		<th>6</th>
		<th>7</th>
		<th>8</th>
		
		</tr>
		`;
		arr.forEach((col,cIdx) => {
			tmp+=`<tr>
				<th>${cIdx+1}</th>`;
			col.forEach((element,rIdx)=> {
				tmp+=`<td id='${cIdx+1},${rIdx+1}'>${Number(element)}</td>`;
			});
			tmp+=`</tr>`;
		});
		tmp+=`</table>`;
		return tmp;
	},

	
	calendar:(_fileDict	) => {
		var tmp =`
	<script src="/lib/calendar.js"></script>`;
		for (var title in _fileDict) {
			tmp+=`<p hidden id='${title}'>${_fileDict[title]}</p>`;
		}
		tmp+=`
	<h1 style="margin:0px" id='currentYear'></h1>
	<div><button style="display:inline-block" onclick="prevMonth()">◁</button><p style="display:inline-block" id="currentMonth" name=''></p><p hidden id="currentFirst"></p><button style="display:inline-block" onclick="nextMonth()">▷</button></div>
	<div id="calendar"></div>
	<script>
	document.getElementById('currentYear').innerText=currentYear;
	document.getElementById('currentMonth').name=today.getMonth();
	document.getElementById('currentMonth').innerText=monthList[today.getMonth()][0];
	document.getElementById('currentFirst').innerText=getFirst();
	document.getElementById('calendar').innerHTML=drawCalendar(document.getElementById('currentMonth').name, document.getElementById('currentFirst').innerText);

	</script>
	`;
		return tmp;
	}
}
